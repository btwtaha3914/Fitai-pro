from uuid import uuid4
from fastapi.testclient import TestClient
from sqlalchemy import select
from app.main import app,settings,hasher
from app.db import Session,User,engine,get_db,AdminEvent


import pytest


@pytest.mark.parametrize("role,allowed", [
    ("platform",{"users","stats","community"}),
    ("support",{"users"}),
    ("content",{"content","exercises/archived"}),
    ("fitness",{"content","exercises/archived"}),
    ("nutrition",{"content"}),
    ("moderator",{"community"}),
    ("ai",set()),("finance",set())
])
def test_staff(role,allowed):
    with engine.connect() as conn,conn.begin() as outer:
        def testing():
            with Session(bind=conn,join_transaction_mode="create_savepoint") as db:
                yield db
        app.dependency_overrides[get_db]=testing
        try:
            origin=settings.app_origin
            owner,staff=[TestClient(app,base_url=origin+"/api/v1/",headers={"origin":origin}) for _ in range(2)]
            password=uuid4().hex
            for client,initial in [(owner,"admin"),(staff,"user")]:
                email=uuid4().hex+"@example.com"
                with Session(bind=conn,join_transaction_mode="create_savepoint") as db:
                    u=User(email=email,password_hash=hasher.hash(password),role=initial,name="Test",experience="Advanced")
                    db.add(u)
                    db.commit()
                    uid=u.id
                assert client.post("login",json=dict(email=email,password=password)).status_code==200
            change=dict(action="assign",role=role,password=password)
            assert owner.put(f"admin/users/{uid}",json=change).status_code==200
            assert staff.get("admin/overview").status_code==401
            assert staff.post("login",json=dict(email=email,password=password)).status_code==200
            overview=staff.get("admin/overview").json()
            assert overview["role"]==role and overview["staff"]=={}
            if role!="platform":
                assert not overview["events"] and not overview["series"]
            for path in ["users","stats","community","content","exercises/archived"]:
                assert staff.get("admin/"+path).status_code==(200 if path in allowed else 403)
            oid=owner.get("admin/overview").json()["selfId"]
            assert staff.put(f"admin/users/{oid}",json=dict(change,role="admin")).status_code==403
            assert staff.put(f"admin/users/{oid}",json=dict(action="revoke",password=password)).status_code==403
            assert staff.get("admin/reviews").status_code==(200 if role=="fitness" else 403)
            if role=="fitness":
                ex=staff.get("admin/reviews").json()["exercises"][0]
                code=uuid4().hex
                row=dict(session=code,exercise=ex["id"],exercise_revision=ex["revision"],unit="reps",observed=5,estimated=4,view="side",outcome="missed",cue="Test fixture only",consent=True,qualified=True)
                assert staff.put("admin/reviews",json=dict(row,consent=False)).status_code==422
                assert staff.put("admin/reviews",json=row).status_code==200
                assert staff.put("admin/reviews",json=row).status_code==409
                path=f"admin/reviews/{ex['id']}/{code}?revision=1"
                assert staff.put(path,json={}).status_code==403
                assert owner.put(path,json={}).status_code==200
            if role=="support":
                url=f"admin/users/{uid}"
                update=dict(action="permissions",access=["users"],expected=role,password=password)
                assert owner.put(url,json=dict(update,access=["roles"])).status_code==422
                assert owner.put(url,json=dict(update,password="wrong-password-here")).status_code==403
                assert owner.put(url,json=update).status_code==200
                assert staff.get("admin/overview").status_code==401
                assert staff.post("login",json=dict(email=email,password=password)).status_code==200
                assert staff.get("admin/overview").json()["access"]==["users"]
                assert owner.get("admin/users",params={"role":"staff","q":email}).json()["users"][0]["access"]==["users"]
                assert owner.put(url,json=dict(action="remove",expected=role,password=password)).status_code==200
                assert staff.post("login",json=dict(email=email,password=password)).status_code==200
                assert staff.get("me").json()["role"]=="user"
                assert staff.get("admin/overview").status_code==403
        finally:
            app.dependency_overrides.pop(get_db)
            outer.rollback()


def test_management():
    with engine.connect() as conn,conn.begin() as outer:
        def testing():
            with Session(bind=conn,join_transaction_mode="create_savepoint") as db:
                yield db
        app.dependency_overrides[get_db]=testing
        try:
            exercise_controls(conn)
        finally:
            app.dependency_overrides.pop(get_db)
            outer.rollback()


def exercise_controls(conn):
    origin=settings.app_origin
    def client():
        return TestClient(app,base_url=origin+"/api/v1/",headers={"origin":origin})
    a,m,guest=client(),client(),client()
    passwords=[]
    for c,role in [(a,"admin"),(m,"user")]:
        cred=dict(email=uuid4().hex+"@example.com",password=uuid4().hex)
        with Session(bind=conn,join_transaction_mode="create_savepoint") as db:
            u=User(email=cred["email"],password_hash=hasher.hash(cred["password"]),role=role,name="Test",experience="Advanced")
            db.add(u)
            db.commit()
            uid=u.id
        passwords.append(cred)
        assert c.post("login",json=cred).status_code==200
    for url in ["admin/overview","admin/users","admin/content","admin/stats","admin/exercises/archived","admin/community"]:
        assert guest.get(url).status_code==401
        assert m.get(url).status_code==403
        assert a.get(url).status_code==200
    stats=a.get("admin/overview").json()
    assert len(stats["series"])==30 and "password" not in a.get("admin/users").text
    action=dict(action="suspend",password=passwords[0]["password"])
    url=f"admin/users/{uid}"
    assert m.put(url,json=action).status_code==403
    assert a.put(url,json=dict(action,password=uuid4().hex)).status_code==403
    assert a.put(f"admin/users/{stats['selfId']}",json=action).status_code==403
    assert a.put(url,json=action).status_code==200
    assert m.get("me").status_code==401
    assert m.post("login",json=passwords[1]).status_code==401
    for verb in ["restore","promote","demote","revoke"]:
        assert a.put(url,json=dict(action,action=verb)).status_code==200
        assert m.get("me").status_code==401
        assert m.post("login",json=passwords[1]).status_code==200
        assert m.get("admin/users").status_code==(200 if verb=="promote" else 403)
    template={"name":"Demo","description":"Preview","moves":[{"id":4,"sets":2,"reps":8}]}
    recipe={"title":"Oats","steps":"Simmer","slot":"breakfast","minutes":8,"ingredients":[{"id":8120,"grams":50},{"id":1077,"grams":100}]}
    for name,body in [("workouts",template),("recipes",recipe)]:
        path=f"admin/{name}?revision=0&published=true"
        assert m.put(path,json=body).status_code==403
        res=a.put(path,json=body)
        assert res.status_code==200,res.text
        key=res.json()["key"]
        assert a.put(path+"&key="+key,json=body).status_code==409
        if name=="workouts":
            assert key in m.get("workout-templates").text
        else:
            item=next(r for r in m.get("meal-board").json()["recipes"] if r["key"]==key)
            assert item["tags"]==["Milk"]
        assert a.put(f"admin/{name}?revision=1&published=false&key={key}",json=body).status_code==200
        assert key not in m.get("workout-templates" if name=="workouts" else "meal-board").text
    changes=dict(signup=False,posting=False,notice="Testing",banner="Hello",tour=False)
    path="admin/settings?revision="+str(stats["revision"])
    assert m.put(path,json=changes).status_code==403
    assert a.put(path,json=changes).status_code==200
    assert a.put(path,json=changes).status_code==409
    assert guest.get("site").json()==dict(banner="Hello",tour=False,faq=True,featured=True)
    assert m.get("me").json()["notice"]=="Testing"
    assert m.post("community",json={"content":"Hi"}).status_code==403
    assert guest.post("register",json=dict(passwords[1],name="Demo",experience="Beginner")).status_code==403
    assert a.get("admin/overview").json()["events"][0]["operation"].startswith("settings")


def test_rate_limit():
    from app.main import attempts,lock
    c=TestClient(app,base_url=settings.app_origin,headers={"origin":settings.app_origin})
    for _ in range(20):
        assert c.post("/api/v1/login",json={}).status_code==422
    assert c.post("/api/v1/login",json={}).status_code==429
