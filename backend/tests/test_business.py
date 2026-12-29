from uuid import uuid4
from fastapi.testclient import TestClient
from app.db import Session,User,engine,get_db
from app.main import app,settings,hasher
from app.subscriptions import Membership
from app import business
from app.videos import PUBLIC


def test_workspace(tmp_path,monkeypatch):
    monkeypatch.setattr(business,"ROOT",tmp_path)
    with engine.connect() as conn,conn.begin() as outer:
        def testing():
            with Session(bind=conn,join_transaction_mode="create_savepoint") as db:
                yield db
        app.dependency_overrides[get_db]=testing
        try:
            exercise(conn)
        finally:
            app.dependency_overrides.pop(get_db)
            outer.rollback()


def exercise(conn):
    origin=settings.app_origin
    clients=[]
    for n in range(5):
        with Session(bind=conn,join_transaction_mode="create_savepoint") as db:
            password=uuid4().hex
            u=User(email=uuid4().hex+"@example.com",name="QA"+str(n),experience="Advanced",password_hash=hasher.hash(password))
            db.add(u)
            db.flush()
            if n<2:
                db.add(Membership(user_id=u.id,tier="Business",source="grant"))
            db.commit()
            c=TestClient(app,base_url=origin+"/api/v1/",headers={"origin":origin})
            assert c.post("login",json=dict(email=u.email,password=password)).status_code==200
            c.email=u.email
            c.uid=u.id
            clients.append(c)
    o,other,a,b,t=clients
    brand=dict(name="Team QA")
    assert a.post("business",json=brand).status_code==403
    path="business/"+str(o.post("business",json=brand).json()["id"])
    assert other.get(path).status_code==403
    assert o.post("business",json=brand).status_code==409
    for c in (a,b,t):
        role="trainer" if c==t else "client"
        data=dict(email=c.email,role=role)
        code=o.post(path+"/invite",json=data).json()["code"]
        assert other.post("business/join",json=dict(code=code)).status_code==403
        assert c.post("business/join",json=dict(code=code,share=c==a)).status_code==200
        assert c.post("business/join",json=dict(code=code)).status_code==403
        c.sid=c.get(path).json()["selfSeat"]
    assert o.post(path+"/invite",json=dict(email=other.email,role="trainer")).status_code==409
    assert t.post(path+"/invite",json=dict(email=other.email,role="client")).status_code==403
    assert len(a.get(path).json()["people"])==1
    def add(c,k,*ids,**kw):
        return c.post(path+"/records",json=dict(kind=k,text=k+" QA",seats=list(ids),**kw))
    assert add(a,"note",a.sid).status_code==403
    assert add(a,"message",b.sid).status_code==403
    assert add(t,"note",a.sid).status_code==200
    assert add(t,"assessment",a.sid).status_code==200
    assert add(o,"payment",a.sid,cents=300).status_code==200
    assert add(t,"payment",a.sid,cents=300).status_code==403
    assert add(a,"check-in",a.sid).status_code==200
    assert add(a,"message",a.sid).status_code==200
    assert add(t,"meals",a.sid,b.sid,recipes=["pasta"]).status_code==200
    assert t.put("plan",json=dict(name="Trainer set",moves=[dict(id=4,sets=3,reps=10)])).status_code==200
    assert add(t,"workout",a.sid,b.sid).status_code==200
    assert add(o,"appointment",a.sid,b.sid,start="2030-05-01T12:00:00Z").status_code==200
    assert add(t,"appointment",a.sid,start="2030-05-01T12:20:00Z").status_code==409
    assert add(o,"appointment",b.sid,start="2030-05-02T12:00:00Z",host=t.sid).status_code==200
    assert add(t,"appointment",a.sid,start="2030-05-02T12:15:00Z").status_code==409
    assert add(o,"appointment",a.sid,start="2030-05-02T12:15:00Z",host=b.sid).status_code==422
    assert add(o,"appointment",a.sid,start="2030-05-02T12:15:00Z").status_code==200
    assert "note QA" not in a.get(path).text and "payment QA" not in t.get(path).text
    assert "message QA" not in b.get(path).text
    assert next(x for x in o.get(path).json()["people"] if x["id"]==b.sid)["stats"] is None
    assert a.put(path+f"/seat/{a.sid}?action=private").status_code==200
    assert next(x for x in o.get(path).json()["people"] if x["id"]==a.sid)["stats"] is None
    payload=(PUBLIC/"demos/donkey-calf-raise.mp4").read_bytes()
    assert t.post(path+"/clips?title=demo",content=payload).status_code==200
    rid=t.get(path).json()["records"][0]["id"]
    assert add(t,"video",a.sid,video=rid).status_code==200
    clip=a.get(path).json()["records"][0]["id"]
    file=path+"/clips/"+str(clip)
    assert a.get(file,headers={"range":"bytes=0-31"}).content==payload[:32]
    assert b.get(file).status_code==403
    assert a.post(path+"/clips?title=form",content=payload).status_code==200
    private=a.get(path).json()["records"][0]["id"]
    assert o.get(path+"/clips/"+str(private)).status_code==200
    assert b.get(path+"/clips/"+str(private)).status_code==403
    assert a.put(path+f"/records/{private}?action=Archive").status_code==200
    assert o.get(path+"/clips/"+str(private)).status_code==403
    assert add(t,"feedback",a.sid,video=clip,second=2).status_code==200
    assert o.put(path+f"/seat/{t.sid}?action=scheduler").status_code==200
    assert t.get(file).status_code==403
    assert {x["kind"] for x in t.get(path).json()["records"]}=={"appointment"}
    assert o.put(path+f"/seat/{b.sid}?action=remove").status_code==200
    assert b.get(path).status_code==403
    with Session(bind=conn,join_transaction_mode="create_savepoint") as db:
        db.get(Membership,o.uid).tier="Basic"
        db.commit()
    assert a.get(file).status_code==403
    assert t.get(path).status_code==403
