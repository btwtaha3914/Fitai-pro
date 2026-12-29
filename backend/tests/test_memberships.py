from datetime import UTC,datetime,timedelta
from uuid import uuid4
from fastapi.testclient import TestClient
from app.main import app,settings,hasher
from app.db import Session,User,engine,get_db
from app.subscriptions import Membership


def test_entitlements():
    with engine.connect() as conn,conn.begin() as outer:
        def testing():
            with Session(bind=conn,join_transaction_mode="create_savepoint") as db:
                yield db
        app.dependency_overrides[get_db]=testing
        try:
            check(conn)
        finally:
            app.dependency_overrides.pop(get_db)
            outer.rollback()


def check(conn):
    origin=settings.app_origin
    owner,member=[TestClient(app,base_url=origin+"/api/v1/",headers={"origin":origin}) for _ in range(2)]
    secret=uuid4().hex
    for c,role in [(owner,"admin"),(member,"user")]:
        with Session(bind=conn,join_transaction_mode="create_savepoint") as db:
            u=User(email=uuid4().hex+"@example.com",name="QA",password_hash=hasher.hash(secret),role=role,experience="Beginner")
            db.add(u)
            db.commit()
            uid=u.id
            assert c.post("login",json=dict(email=u.email,password=secret)).status_code==200
    info=lambda:member.get("membership").json()
    assert info()["tier"]=="Basic"
    assert member.get("admin/plans").status_code==403
    assert member.get("progress/summary?today=2026-05-01").status_code==403
    assert member.post("membership/generate").status_code==200
    assert member.post("membership/generate").status_code==429
    assert member.post("coach",json={"today":"2026-05-01","text":"Build a workout plan"}).status_code==429
    assert info()["usage"].get("messages",0)==0
    routine={"name":"test","moves":[]}
    assert member.put("plan",json=dict(routine,saved=[routine]*4)).status_code==403
    assert member.put("plan",json=dict(routine,saved=[routine]*3)).status_code==200
    rules=info()["plans"]["Basic"]
    revision=rules.pop("revision")
    path=f"admin/plans/Basic?revision={revision}"
    assert member.put(path,json=rules).status_code==403
    assert owner.put(path,json=dict(rules,messages=1)).status_code==200
    assert owner.put(path,json=rules).status_code==409
    assert owner.get("admin/plans").json()["history"]["Basic"][1]["revision"]==revision
    question={"today":"2026-05-01","text":"Hello"}
    assert member.post("coach",json=question).status_code==200
    assert member.delete("coach").status_code==200
    assert member.post("coach",json=question).status_code==429
    assert info()["usage"]["messages"]==1
    assert member.post("membership/trial").status_code==200
    assert info()["tier"]=="Premium"
    assert member.put("plan",json=dict(routine,saved=[routine]*4)).status_code==200
    with Session(bind=conn,join_transaction_mode="create_savepoint") as db:
        db.get(Membership,uid).expires=datetime.now(UTC)-timedelta(seconds=1)
        db.commit()
    assert info()["tier"]=="Basic"
    assert member.post("membership/trial").status_code==409
    assert member.put("plan",json=dict(routine,saved=[routine]*4)).status_code==200
    assert member.put("plan",json=dict(routine,saved=[routine]*5)).status_code==403
    path=f"admin/memberships/{uid}"
    grant=dict(tier="Business",revision=1,password=secret,days=30)
    assert member.put(path,json=grant).status_code==403
    assert owner.put(path,json=grant).status_code==200
    assert owner.put(path,json=grant).status_code==409
    assert info()["tier"]=="Business"
    assert member.get("admin/overview").status_code==403
    assert owner.put(path,json=dict(grant,revision=2,tier="Basic")).status_code==200
    assert info()["tier"]=="Basic"
