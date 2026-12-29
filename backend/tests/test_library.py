from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.db import Exercise, User, Session
from app.main import app, settings


def test_directory():
    client = TestClient(app, base_url=settings.app_origin, headers={"origin":settings.app_origin})
    prefix="/api/v1"
    directory=prefix+"/exercises"
    admin=prefix+"/admin/exercises"
    email=uuid4().hex+"@example.com"
    name="Library test "+uuid4().hex
    try:
        index=client.get(directory+"/index").json()
        assert len(index)>=1016
        assert all(item["youtube"] or item["local"] or item["animation"] for item in index)
        result=client.get(directory,params={"q":"bench dumbbell", "muscle":"Triceps", "equipment":"Dumbbells", "category":"Push", "difficulty":"Intermediate"}).json()
        assert any(x["id"]==1 for x in result["items"])
        assert client.get(directory+"?limit=1&offset=1").json()["items"][0]["id"]==1
        sample=client.get(directory+"/3").json()
        body={k:v for k,v in sample.items() if k not in ["id","archived","revision"]}
        body["name"]=name
        assert client.post(admin,json=body).status_code==401
        assert client.post(prefix+"/register", json={"name":"Editor","email":email,"experience":"Beginner","password":uuid4().hex}).status_code==201
        assert client.post(admin,json=body).status_code==403
        assert client.delete(admin+"/3?revision=1").status_code==403
        with Session() as db:
            db.scalar(select(User).where(User.email==email)).role="admin"
            db.commit()
        assert client.post(admin,json=dict(body,details=dict(body["details"],youtube="bad"))).status_code==422
        response=client.post(admin,json=body)
        assert response.status_code==201
        i=response.json()["id"]
        assert i>=1016
        path=admin+"/"+str(i)
        read=directory+"/"+str(i)
        body["category"]="New category"
        assert client.put(path+"?revision=1",json=body).status_code==200
        assert client.put(path+"?revision=1",json=body).status_code==409
        assert client.get(read).json()["category"]=="New category"
        plan={"name":"Test","moves":[{"id":i,"sets":2,"reps":20}]}
        assert client.put(prefix+"/plan", json=plan).status_code==200
        assert client.delete(path+"?revision=2").status_code==200
        assert client.get(read).status_code==404
        assert client.put(prefix+"/plan",json=plan).status_code==422
        assert client.post(path+"/restore?revision=3").status_code==200
        assert client.get(read).status_code==200
    finally:
        with Session() as db:
            db.execute(delete(User).where(User.email==email))
            db.execute(delete(Exercise).where(Exercise.name==name))
            db.commit()
