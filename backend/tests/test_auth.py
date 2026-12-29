from uuid import uuid4
from fastapi.testclient import TestClient
from sqlalchemy import select, delete
from app.main import app, settings
from app.db import Session, User

def test_accounts():
    origin = {"origin": settings.app_origin}
    client = TestClient(app, base_url=settings.app_origin, headers=origin)
    other = TestClient(app, base_url=settings.app_origin, headers=origin)
    url = "/api/v1"
    email = f"{uuid4().hex}@example.com"
    second_email=f"{uuid4().hex}@example.com"
    login = {"email":email,"password":uuid4().hex}
    body = dict(login, name="Demo", experience="Beginner")
    try:
        assert client.get(url+"/me").status_code == 401
        assert client.post(url+"/register",json=body, headers={"origin":"https://example.org"}).status_code==403
        bad=client.post(url+"/register",json=dict(body,role="admin"))
        assert bad.status_code == 422 and login["password"] not in bad.text
        created=client.post(url+"/register",json=body)
        assert client.post(url+"/membership/trial").status_code==200
        assert created.status_code==201 and created.json()["role"]=="user"
        assert "HttpOnly" in created.headers["set-cookie"]
        assert other.post(url+"/register",json=body).status_code==409
        assert other.get(url+"/me").status_code==401
        assert client.get(url+"/me").json()["email"]==email
        assert client.get(url+"/admin/stats").status_code==403
        plan={"name":"A","moves":[{"id":1015,"sets":2,"reps":8}]}
        assert other.get(url+"/training").status_code==401
        scheduled = dict(plan, date="2026-04-14")
        book = dict(plan, saved=[plan], calendar=[scheduled])
        assert client.put(url+"/plan", json=book).status_code == 200
        assert client.get(url+"/training").json()["plan"] == book
        assert client.put(url+"/plan", json=dict(book, calendar=[scheduled, scheduled])).status_code == 422
        assert client.put(url+"/plan", json=dict(book, calendar=[dict(scheduled, date="2026-02-30")])).status_code == 422
        assert client.put(url+"/plan",json=plan).status_code==200
        assert client.put(url+"/plan",json=dict(plan,moves=[{"id":2147483647,"sets":1,"reps":1}])).status_code==422
        assert client.put(url+"/preferences",json=dict(name="Jo",experience="Advanced",goal="Strength",days=4)).status_code==200
        assert client.post(url+"/history",json=dict(plan=plan,seconds=80)).status_code==201
        prefs=dict(name="Jo",experience="Advanced",goal="Strength",days=4,preferences={"duration":45,"goals":["Mobility"],"environment":"Home"})
        assert client.put(url+"/preferences",json=prefs).status_code==200
        assert client.get(url+"/training").json()["preferences"]["duration"]==45
        assert client.get(url+"/activity").json()[0]["sets"]==2
        from datetime import date
        def chat(text):
            response = client.post(url+"/coach", json={"today": str(date.today()), "text": text})
            assert response.status_code == 200
            return response.json()
        assert chat("Training history")["stats"][2] == 2
        assert chat("Explain chest anatomy")["intent"] == "anatomy"
        assert chat("How do I do a dumbbell curl?")["ids"] == [4]
        assert chat("Replace it")["ids"]
        assert chat("Build a workout plan")["moves"]
        assert chat("Meal ideas")["intent"] == "meal"
        assert chat("How can I train through pain?")["intent"] == "safety"
        assert len(client.get(url+"/coach").json()["messages"]) == 7
        assert other.get(url+"/coach").status_code == 401
        assert client.delete(url+"/coach").status_code == 200
        assert client.get(url+"/coach").json()["messages"] == []
        board_url = url+"/meal-board"
        assert other.get(board_url).status_code == 401
        payload = client.get(board_url).json()
        assert len(payload["recipes"])==24 and len(payload["foods"])==59
        choices = dict(payload["board"], diet="Vegan", allergies=["Peanuts"], calendar={"2026-07-01":{"breakfast":"oats"}})
        assert client.put(board_url,json=dict(choices,calendar={"2026-07-01":{"snack":"peanut"}})).status_code==422
        assert client.put(board_url,json=dict(choices,calendar={"2026-07-01":{"lunch":"tuna"}})).status_code==422
        assert client.put(board_url,json=choices).status_code==200
        assert client.put(board_url,json=choices).status_code==409
        assert client.get(board_url).json()["board"]["calendar"]==choices["calendar"]
        assert "Berry & chia" in chat("Meal ideas")["text"]
        day=url+"/nutrition/2026-07-01"
        assert client.put(day,json={"glasses":2,"lunch":"Rice"}).status_code==200
        assert client.put(day,json={"glasses":-2}).status_code==422
        assert other.get(day).status_code==401
        assert other.get(url+"/activity").status_code==401
        separate=TestClient(app, base_url=settings.app_origin, headers=origin)
        assert separate.post(url+"/register",json=dict(body,email=second_email)).status_code==201
        assert separate.get(day).json()["lunch"]==""
        assert separate.get(url+"/activity").json()==[]
        assert separate.get(url+"/training").json()["plan"]["moves"]==[]
        assert separate.put(day,json={"glasses":1,"lunch":"Peas"}).status_code==200
        assert client.get(day).json()["lunch"]=="Rice"
        previous=client.cookies.get("fitai_session")
        assert client.post(url+"/logout").status_code==200
        assert client.get(url+"/me",headers={"cookie":"fitai_session="+previous}).status_code==401
        assert other.post(url+"/login",json=dict(login,password=uuid4().hex)).status_code==401
        assert other.post(url+"/login",json=login).status_code==200
        saved=other.get(url+"/training").json()
        assert saved["plan"]==plan and saved["history"][0]["seconds"]==80 and saved["days"]==4
        with Session() as db:
            user=db.scalar(select(User).where(User.email==email))
            assert user.password_hash.startswith("$argon2id$")
            user.role="admin"
            db.commit()
        assert other.get(url+"/admin/stats").status_code==200
        assert other.get(day).json()["lunch"]=="Rice"
        assert other.post(url+"/account/code",json={"password":uuid4().hex}).status_code==403
        code=other.post(url+"/account/code",json={"password":login["password"]}).json()["code"]
        new=dict(email=email,code=code,password=uuid4().hex)
        assert client.post(url+"/account/reset",json=new).status_code==200
        assert other.get(url+"/me").status_code==401
        assert client.post(url+"/account/reset",json=new).status_code==400
        assert client.post(url+"/login",json=login).status_code==401
        assert client.post(url+"/login",json=dict(login,password=new["password"])).status_code==200
        assert client.post(url+"/account/change",json=dict(password=new["password"],new_password=uuid4().hex)).status_code==200
        assert client.get(url+"/me").status_code==401
    finally:
        with Session() as db:
            db.execute(delete(User).where(User.email.in_([email,second_email])))
            db.commit()


def test_origin_aliases(monkeypatch):
    client=TestClient(app)
    monkeypatch.setattr(settings,"cookie_secure",False)
    monkeypatch.setattr(settings,"app_origin","http://127.0.0.1:3100/")
    for host in ("localhost","127.0.0.1"):
        for port in (3000,3100):
            assert client.post("/api/v1/login",json={},headers={"origin":f"http://{host}:{port}"}).status_code==422
    for bad in ("null","http://localhost:9000","http://localhost.evil.test:3100","https://example.com"):
        assert client.post("/api/v1/login",json={},headers={"origin":bad}).status_code==403
    assert client.post("/api/v1/login",json={}).status_code==403
    monkeypatch.setattr(settings,"app_origin","https://example.com")
    monkeypatch.setattr(settings,"cookie_secure",True)
    assert client.post("/api/v1/login",json={},headers={"origin":"http://localhost:3100"}).status_code==403
