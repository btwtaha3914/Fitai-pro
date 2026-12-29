from uuid import uuid4
from datetime import date, datetime, timezone
from sqlalchemy import delete,select
from fastapi.testclient import TestClient
from app.main import app,settings
from app.db import Session, User

def test_access_and_moderation():
    url=settings.app_origin
    def client():
        return TestClient(app,base_url=url+"/api/v1/",headers={"origin":url})
    a,b,mod,guest=[client() for _ in range(4)]
    emails=[]
    try:
        for path in ["community","progress","admin/community"]:
            assert guest.get(path).status_code==401
        for c in (a,b,mod):
            emails.append(uuid4().hex+"@example.com")
            assert c.post("register",json={"email":emails[-1],"name":"Private Name","password":uuid4().hex,"experience":"Beginner"}).status_code==201
        with Session() as db:
            db.scalar(select(User).where(User.email==emails[-1])).role="admin"
            db.commit()
        today=str(date.today())
        assert a.put("measurements",json=dict(metric="Weight",day=today,value=74.5)).status_code==200
        assert a.put("measurements",json=dict(metric="Weight",day=today,value=75)).status_code==200
        entry=a.get("progress").json()["measurements"]
        assert len(entry)==1 and entry[0]["value"]==75
        assert mod.get("progress").json()["measurements"]==[]
        b.delete("measurements/"+str(entry[0]["id"]))
        assert a.get("progress").json()["measurements"]==entry
        assert a.post("community",json={"content":"First","badge":"First finish"}).status_code==422
        assert a.post("history",json={"seconds":90,"plan":{"name":"Private workout","moves":[{"id":4,"sets":2,"reps":10,"kg":7.5,"unit":"reps"}]}}).status_code==201
        assert a.get("progress").json()["badges"][0]["earned"]
        assert a.post("membership/trial").status_code==200
        recap=a.get("progress/summary?today="+str(datetime.now(timezone.utc).date()))
        assert recap.status_code==200 and "2 sets" in recap.json()["text"]
        assert b.get("progress").json()["history"]==[]
        r=a.post("community",json={"content":"My first session","badge":"First finish"})
        assert r.status_code==201
        eid=r.json()["id"]
        post="community/"+str(eid)
        assert b.delete(post).status_code==404
        assert b.put(post+"/like?active=true").status_code==200
        assert b.put(post+"/like?active=true").status_code==200
        cid=b.post("community",json={"content":"Congratulations","parent":eid}).json()["id"]
        item=next(p for p in b.get("community").json()["posts"] if p["id"]==eid)
        assert item["likes"]==1 and item["comments"][0]["id"]==cid
        assert "Private" not in str(item) and emails[0] not in str(item)
        assert a.get("admin/community").status_code==403
        assert a.put("admin/"+post,json=dict(action="hide")).status_code==403
        assert b.post(post+"/report",json=dict(reason="Spam")).status_code==200
        assert any(i["id"]==eid for i in mod.get("admin/community").json())
        assert mod.put("admin/"+post,json=dict(action="hide")).status_code==200
        feed=a.get("community").json()
        assert not any(p["id"]==eid for p in feed["posts"])
        assert not any(c["id"]==cid for c in feed["activity"])
        assert b.post("community",json={"content":"Hidden","parent":eid}).status_code==404
        assert mod.put("admin/"+post,json=dict(action="restore")).status_code==200
        assert b.put(post+"/like?active=false").status_code==200
        assert a.delete(post).status_code==200
        a.delete("measurements/"+str(entry[0]["id"]))
        assert not a.get("progress").json()["measurements"]
    finally:
        with Session() as db:
            db.execute(delete(User).where(User.email.in_(emails)))
            db.commit()
