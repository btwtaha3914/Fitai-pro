import json,time,hmac,hashlib
from datetime import UTC,datetime,timedelta
from uuid import uuid4
import pytest
from fastapi.testclient import TestClient
from app.db import Session,User,engine,get_db,settings
from app.main import app,hasher
from app import billing,gateway


@pytest.fixture
def env(monkeypatch):
    monkeypatch.setattr(settings,"billing_mode","sandbox")
    with engine.connect() as conn,conn.begin() as outer:
        def session():
            return Session(bind=conn,join_transaction_mode="create_savepoint")
        def testing():
            with session() as db:
                yield db
        app.dependency_overrides[get_db]=testing
        try:
            users=[]
            for role in ("user","finance","user"):
                c=TestClient(app,base_url=settings.app_origin+"/api/v1/",headers={"origin":settings.app_origin})
                c.password=uuid4().hex
                with session() as db:
                    u=User(name="Billing QA",role=role,email=uuid4().hex+"@example.com",experience="Advanced",password_hash=hasher.hash(c.password))
                    db.add(u)
                    db.commit()
                    c.uid=u.id
                    assert c.post("login",json=dict(email=u.email,password=c.password)).status_code==200
                users.append(c)
            yield *users,session
        finally:
            app.dependency_overrides.pop(get_db)
            outer.rollback()


def test_simulator(env):
    c,f,b,session=env
    assert c.get("admin/finance").status_code==403
    assert c.post("billing/webhook",json={}).status_code==404
    code="QA"+uuid4().hex[:8].upper()
    assert f.post("admin/finance/coupons",json=dict(code=code,tier="Premium",percent=25,days=1)).status_code==200
    def data():return c.get("billing").json()
    def action(k):
        return c.post("billing/manage",json=dict(action=k,version=data()["contract"]["revision"]))
    p=data()["plans"]["Premium"]
    args=dict(tier="Premium",cycle="monthly",revision=p["revision"],amount=0,coupon=code)
    quote=c.post("billing/quote",json=args).json()
    order=dict(args,amount=quote["amount"],version=0,payment="success")
    assert quote["amount"]==p["monthly"]-(p["monthly"]*25+50)//100
    assert c.post("billing/checkout",json=dict(order,amount=1)).status_code==409
    assert c.post("billing/checkout",json=order).status_code==200
    assert c.post("billing/checkout",json=order).status_code==409
    assert c.post("billing/quote",json=args).status_code==422
    assert c.post("membership/trial").status_code==409
    assert data()["tier"]=="Premium"
    inv=data()["invoices"][0]
    assert not b.get("billing").json()["invoices"]
    path="admin/finance/refunds/"+inv["id"]
    refund=dict(cents=25,expected=0,reason="Duplicate",password=f.password)
    assert c.post(path,json=refund).status_code==403
    assert f.post(path,json=refund).status_code==200
    assert f.post(path,json=refund).status_code==409
    assert f.post(path,json=dict(refund,expected=25,cents=inv["amount"])).status_code==409
    assert f.post(path,json=dict(refund,expected=25,cents=inv["amount"]-25)).status_code==200
    assert data()["invoices"][0]["refunded"]==inv["amount"]
    assert action("cancel").status_code==200
    assert action("resume").status_code==200
    business=data()["plans"]["Business"]
    assert c.post("billing/checkout",json=dict(order,tier="Business",cycle="annual",revision=business["revision"],coupon="",amount=business["annual"],version=data()["contract"]["revision"])).status_code==200
    def advance():
        with session() as db:
            row=db.get(billing.Contract,c.uid)
            due=row.due
            billing.renew(db,row,due)
            billing.renew(db,row,due)
            db.commit()
    advance()
    assert data()["tier"]=="Business" and len(data()["invoices"])==2
    assert c.get("membership").json()["billing"]["state"]=="active"
    assert action("fail_next").status_code==200
    advance()
    assert data()["tier"]=="Basic" and data()["contract"]["state"]=="past_due"
    assert c.get("membership").json()["billing"]["state"]=="past_due"
    assert b.get("membership").json()["billing"] is None
    assert action("retry").status_code==200
    assert data()["tier"]=="Business"
    assert action("cancel").status_code==200
    advance()
    assert data()["tier"]=="Basic"
    assert b.post("billing/checkout",json=dict(order,payment="decline")).status_code==200
    assert b.get("billing").json()["tier"]=="Basic"
    assert f.get("admin/finance").status_code==200
    assert billing.period_end(datetime(2024,1,31,tzinfo=UTC),"monthly",31).day==29


def test_stripe_signed_events(env,monkeypatch):
    c,f,other,session=env
    secret="whsec_"+uuid4().hex
    monkeypatch.setattr(settings,"billing_mode","stripe_test")
    monkeypatch.setattr(settings,"stripe_secret_key","sk_test_fixture")
    monkeypatch.setattr(settings,"stripe_webhook_secret",secret)
    monkeypatch.setattr(settings,"stripe_prices",{"Premium.monthly":"price_test"})
    p=c.get("billing").json()["plans"]["Premium"]
    price=dict(active=True,currency="usd",unit_amount=p["monthly"],id="price_test",recurring=dict(interval="month",interval_count=1))
    t=int(time.time())
    stub={"customers":{"id":"cus_demo"},"prices/price_test":price,
          "checkout/sessions":{"url":"https://checkout.stripe.com/c/test","id":"cs_demo"},
          "checkout/sessions/cs_demo":dict(id="cs_demo",customer="cus_demo",client_reference_id=str(c.uid),status="complete",subscription="sub_demo"),
          "subscriptions/sub_demo":dict(customer="cus_demo",metadata=dict(fitai_user=str(c.uid)),items=dict(data=[dict(price=price,quantity=1)]),current_period_end=t+3600,latest_invoice="in_demo",status="active",cancel_at_period_end=False),
          "invoices/in_demo":dict(customer="cus_demo",subscription="sub_demo",currency="usd",id="in_demo",created=t,status="paid",amount_paid=p["monthly"],subtotal=p["monthly"],period_start=t,period_end=t+3600,attempt_count=1,payment_intent="pi_demo"),
          "refunds":dict(status="succeeded")}
    monkeypatch.setattr(gateway,"call",lambda path,*args:stub[path])
    order=dict(tier="Premium",cycle="monthly",coupon="",amount=p["monthly"],revision=p["revision"],version=0,payment="stripe")
    assert c.post("billing/checkout",json=order).status_code==200
    assert c.get("billing").json()["tier"]=="Basic"
    body=json.dumps(dict(id="evt_"+uuid4().hex,object="event",type="invoice.paid",livemode=False,data=dict(object={"id":"in_demo","customer":"cus_demo"}))).encode()
    guest=TestClient(app,base_url=settings.app_origin+"/api/v1/")
    assert guest.post("billing/webhook",content=body).status_code==400
    v=hmac.new(secret.encode(),str(t).encode()+b"."+body,hashlib.sha256).hexdigest()
    send=lambda:guest.post("billing/webhook",content=body,headers={"Stripe-Signature":f"t={t},v1={v}"})
    assert send().status_code==200
    assert send().json()["duplicate"]
    assert c.get("billing").json()["tier"]=="Premium"
    assert f.post("admin/finance/refunds/in_demo",json=dict(cents=10,expected=0,reason="Test refund",password=f.password)).status_code==200
    assert c.get("billing").json()["invoices"][0]["refunded"]==10

def test_public_pricing(env):
    c,*_=env
    anonymous=TestClient(app,base_url=settings.app_origin+"/api/v1/")
    data=anonymous.get("pricing").json()
    assert set(data)=={"plans","labels"}
    assert data["plans"]=={k:v for k,v in c.get("membership").json()["plans"].items() if v["active"]}
    assert anonymous.get("membership").status_code==401
