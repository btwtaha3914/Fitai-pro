from uuid import uuid4
from datetime import datetime, UTC, timedelta
from fastapi.testclient import TestClient
from app.main import app,settings,hasher
from app.db import Session,User,engine,get_db
from app.subscriptions import Membership
from app import videos


def test_video_library(tmp_path,monkeypatch):
    monkeypatch.setattr(videos,"ROOT",tmp_path)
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
    staff,member,guest=[TestClient(app,base_url=origin+"/api/v1/",headers={"origin":origin}) for _ in range(3)]
    for c,role in [(staff,"content"),(member,"user")]:
        with Session(bind=conn,join_transaction_mode="create_savepoint") as db:
            secret=uuid4().hex
            u=User(email=uuid4().hex+"@example.com",name="Test",role=role,experience="Advanced",password_hash=hasher.hash(secret))
            db.add(u)
            db.commit()
            uid=u.id
            assert c.post("login",json=dict(email=u.email,password=secret)).status_code==200
    path="admin/videos"
    assert guest.get(path).status_code==401
    assert member.get(path).status_code==403
    rows=staff.get(path).json()
    assert len(rows)>=1016
    r=next(x for x in rows if x["exercise"]==4)
    base=dict(exercise=4,revision=r["revision"],clips=r["clips"])
    standard=base["clips"][0]
    upload="admin/video-upload"
    assert member.post(upload,content=b"no").status_code==403
    assert staff.post(upload,content=b"not media").status_code==422
    sample=(videos.PUBLIC/"demos"/"donkey-calf-raise.mp4").read_bytes()
    res=staff.post(upload,content=sample)
    assert res.status_code==200,res.text
    token=res.json()["code"]
    key=uuid4().hex
    clip=dict(standard,source="Upload",tier="Premium",key=key,code=token,preferred=True,kind="Side",rights="QA",cues=[dict(start=0,end=2,text="Test")])
    assert staff.put(path,json=[dict(base,clips=[clip])]).status_code==422
    assert staff.put(path,json=[dict(base,clips=[standard,dict(clip,source="YouTube",code="abc123XYZ89")])]).status_code==422
    business=dict(clip,key=uuid4().hex,tier="Business")
    payload=[dict(base,clips=[standard,clip,business])]
    assert staff.put(path,json=payload).status_code==200
    assert staff.put(path,json=payload).status_code==409
    url="videos/4"
    file=url+"/"+key+"/file"
    assert guest.get(file).status_code==403
    assert member.get(file+"?manage=true").status_code==403
    assert member.get(url+"?preview=Premium").status_code==403
    assert staff.get(url+"?preview=Business").json()["clips"][0]["tier"]=="Business"
    assert token not in guest.get(url).text
    assert member.post("membership/trial").status_code==200
    assert member.get(url).json()["clips"][0]["key"]==key
    assert member.get(url+"/"+business["key"]+"/file").status_code==403
    poster=url+"/"+key+"/poster"
    assert guest.get(poster).status_code==403
    assert member.get(poster).content.startswith(bytes.fromhex("ffd8"))
    chunk=member.get(file,headers={"range":"bytes=0-50"})
    assert chunk.status_code==206 and chunk.content==sample[:51]
    assert member.post(url+"/"+key+"/event?kind=plays").status_code==204
    assert next(x for x in staff.get(path).json() if x["exercise"]==4)["metrics"][key]["plays"]==1
    with Session(bind=conn,join_transaction_mode="create_savepoint") as db:
        db.get(Membership,uid).expires=datetime.now(UTC)-timedelta(seconds=1)
        db.commit()
    assert member.get(file).status_code==403
    assert staff.get(file+"?manage=true").status_code==200
    assert staff.put(path,json=[dict(base,revision=base["revision"]+1)]).status_code==200
    assert staff.get(file+"?manage=true").status_code==404
    assert len(staff.get(path+"/4/history").json())>=3
