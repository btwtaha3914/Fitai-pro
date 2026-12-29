"""Sandbox subscriptions and Stripe-hosted test checkout. All amounts are USD cents."""
import asyncio
import calendar
import logging
from contextlib import asynccontextmanager
from datetime import UTC,datetime,timedelta
from typing import Literal
from uuid import uuid4
from fastapi import Depends,HTTPException,Request
from pydantic import BaseModel,ConfigDict,Field,SecretStr
from sqlalchemy import DateTime,ForeignKey,select,func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped,mapped_column
from argon2.exceptions import VerifyMismatchError
from .db import Base,Session,User,audit,settings,engine
from .subscriptions import Membership,versions,lock,effective
from .permissions import allows

class Contract(Base):
    __tablename__="billing_accounts"
    user_id:Mapped[int]=mapped_column(ForeignKey("users.id",ondelete="CASCADE"),primary_key=True)
    mode:Mapped[str]
    state:Mapped[str]
    tier:Mapped[str]
    cycle:Mapped[str]
    price:Mapped[int]
    due:Mapped[datetime|None]=mapped_column(DateTime(timezone=True),index=True)
    revision:Mapped[int]=mapped_column(default=0)
    customer:Mapped[str|None]=mapped_column(unique=True)
    subscription:Mapped[str|None]=mapped_column(unique=True)
    options:Mapped[dict]=mapped_column(JSONB,default=dict)


class Invoice(Base):
    __tablename__="billing_invoices"
    id:Mapped[str]=mapped_column(primary_key=True)
    user_id:Mapped[int]=mapped_column(ForeignKey("users.id",ondelete="CASCADE"),index=True)
    mode:Mapped[str]
    tier:Mapped[str]
    cycle:Mapped[str]
    amount:Mapped[int]
    refunded:Mapped[int]=mapped_column(default=0)
    state:Mapped[str]
    issued:Mapped[datetime]=mapped_column(DateTime(timezone=True),index=True)
    details:Mapped[dict]=mapped_column(JSONB)


class Discount(Base):
    __tablename__="billing_discounts"
    code:Mapped[str]=mapped_column(primary_key=True)
    percent:Mapped[int]
    tier:Mapped[str]
    expires:Mapped[datetime]=mapped_column(DateTime(timezone=True))
    active:Mapped[bool]


class Notice(Base):
    __tablename__="billing_notices"
    id:Mapped[str]=mapped_column(primary_key=True)
    kind:Mapped[str]
    created:Mapped[datetime]=mapped_column(DateTime(timezone=True),server_default=func.now())


class Strict(BaseModel):
    model_config=ConfigDict(extra="forbid")


class Choice(Strict):
    tier:Literal["Premium","Business"]
    cycle:Literal["monthly","annual"]
    coupon:str=Field(default="",max_length=32)
    revision:int=Field(ge=0)
    amount:int=Field(ge=0)


class Order(Choice):
    payment:Literal["success","decline","stripe"]
    version:int=Field(ge=0)


class Action(Strict):
    action:Literal["cancel","resume","retry","undo","portal","fail_next","recover","sync","discard"]
    version:int


class Promo(Strict):
    code:str=Field(pattern="^[A-Z0-9_-]{3,32}$")
    percent:int=Field(ge=1,le=90)
    tier:Literal["Premium","Business","All"]
    days:int=Field(ge=1,le=365)


class Refund(Strict):
    cents:int=Field(ge=1)
    expected:int=Field(ge=0)
    reason:str=Field(min_length=3,max_length=160)
    password:SecretStr=Field(min_length=12,max_length=128)


def now():
    return datetime.now(UTC)


def check(ok,msg="Billing request unavailable.",code=409):
    if not ok:
        raise HTTPException(code,msg)


def mode():
    if settings.billing_mode=="stripe_test":
        check(settings.stripe_secret_key.startswith("sk_test_") and settings.stripe_webhook_secret.startswith("whsec_")
              and settings.stripe_prices,"Stripe test setup incomplete.",503)
        return "stripe_test"
    check(settings.billing_mode=="sandbox" and settings.app_origin.startswith(("http://127.0.0.1:","http://localhost:"))
          and engine.url.host in ("127.0.0.1","localhost"),"Local simulator disabled.",503)
    return "sandbox"


def managed(db,uid):
    row=db.get(Contract,uid)
    return bool(row and row.state not in ("ended","idle"))


def quote(db,uid,choice):
    p=versions(db,choice.tier)[0]
    price=p[choice.cycle]
    check(p["active"] and price>0,"This option is not available.")
    check(choice.revision==p["revision"],"Prices changed. Refresh the plans.")
    code=choice.coupon.strip().upper()
    discount=0
    if code:
        promo=db.get(Discount,code)
        check(promo and promo.active and promo.expires>now() and promo.tier in ("All",choice.tier),"Invalid or expired coupon.",422)
        check(not db.scalar(select(Invoice.id).where(Invoice.user_id==uid,Invoice.state=="paid",
              Invoice.details["coupon"].astext==code).limit(1)),"Coupon already redeemed.",422)
        discount=(price*promo.percent+50)//100
    return dict(price=price,amount=price-discount,discount=discount,coupon=code,cycle=choice.cycle,tier=choice.tier)


def grant(db,row,paid):
    m=db.get(Membership,row.user_id)
    if not m:
        m=Membership(user_id=row.user_id,revision=0)
        db.add(m)
    m.revision+=1
    m.tier=row.tier if paid else "Basic"
    m.expires=row.due if paid else None
    m.source=row.mode if paid else "default"
    m.tried=True


def period_end(start,cycle,anchor):
    i=start.month-1+(12 if cycle=="annual" else 1)
    year=start.year+i//12
    month=i%12+1
    return start.replace(year=year,month=month,day=min(anchor,calendar.monthrange(year,month)[1]))


def simulated(db,row,at,offer=None,fail=False,initial=False):
    q=offer or dict(tier=row.tier,cycle=row.cycle,price=row.price,amount=row.price,discount=0,coupon="")
    anchor=row.options.get("anchor",at.day) if not offer else at.day
    end=period_end(at,q["cycle"],anchor)
    doc=Invoice(id="SIM-"+uuid4().hex[:14].upper(),user_id=row.user_id,mode="sandbox",
        tier=q["tier"],cycle=q["cycle"],amount=q["amount"],issued=at,state="failed" if fail else "paid",
        details=dict(start=at.isoformat(),end=end.isoformat(),coupon=q["coupon"],discount=q["discount"],price=q["price"]))
    db.add(doc)
    row.revision+=1
    if fail and initial:
        row.state="idle"
        row.options={}
        return
    row.tier,row.cycle,row.price=q["tier"],q["cycle"],q["price"]
    row.options={"anchor":anchor}
    if fail:
        row.options=dict(row.options,retries=0,failed=doc.id)
        row.state="past_due"
        row.due=at+timedelta(days=1)
    else:
        row.state="active"
        row.due=end
    grant(db,row,not fail)


def renew(db,row,when):
    if row.mode!="sandbox" or row.state not in ("active","ending","past_due") or not row.due or row.due>when:
        return
    if row.state=="ending" or (row.state=="past_due" and row.options.get("retries",0)>=2):
        row.state="ended"
        row.due=None
        row.revision+=1
        row.options={}
        grant(db,row,False)
    elif row.state=="past_due":
        attempts=row.options["retries"]+1
        row.options=dict(row.options,retries=attempts)
        row.due=when+timedelta(days=2 if attempts==1 else 4)
        row.revision+=1
        failed=db.get(Invoice,row.options["failed"])
        failed.details=dict(failed.details,attempts=attempts+1)
    else:
        simulated(db,row,row.due,row.options.get("change"),row.options.get("fail",False))


def sweep():
    if settings.billing_mode!="sandbox":
        return
    mode()
    with Session() as db:
        ids=db.scalars(select(Contract.user_id).where(Contract.mode=="sandbox",Contract.due<=now()).limit(100)).all()
        for uid in ids:
            lock(db,uid)
            row=db.get(Contract,uid)
            if row:
                renew(db,row,now())
            db.commit()


@asynccontextmanager
async def lifespan(app):
    if __import__("os").getenv("VERCEL"):
        yield
        return
    async def tick():
        while True:
            try:
                await asyncio.to_thread(sweep)
            except Exception:
                logging.exception("Local renewal sweep failed")
            await asyncio.sleep(60)
    worker=asyncio.create_task(tick())
    try:
        yield
    finally:
        worker.cancel()
        await asyncio.gather(worker,return_exceptions=True)


def describe(row):
    if not row:
        return dict(state="idle",revision=0)
    return dict(state=row.state,tier=row.tier,cycle=row.cycle,price=row.price,due=row.due,revision=row.revision,
                change=row.options.get("change"),fail=row.options.get("fail",False),retries=row.options.get("retries",0))


def invoice(i):
    return dict(id=i.id,issued=i.issued,tier=i.tier,cycle=i.cycle,amount=i.amount,state=i.state,mode=i.mode,
                refunded=i.refunded,**{k:v for k,v in i.details.items() if k in
                ("start","end","coupon","discount","price","hosted","receipt","attempts","pending")})


def routes(api,db_type,current,throttle,hasher):
    from . import gateway

    def finance(user=Depends(current)):
        check(allows(user,"finance"),"Finance access required.",403)
        return user

    @api.get("/billing")
    def account(db:db_type,user=Depends(current)):
        active=mode()
        row=db.get(Contract,user.id)
        return dict(mode=active,contract=describe(row),tier=effective(db,user.id),
            plans={t:versions(db,t)[0] for t in ("Premium","Business")},
            invoices=[invoice(i) for i in db.scalars(select(Invoice).where(Invoice.user_id==user.id).order_by(Invoice.issued.desc()))])

    @api.post("/billing/quote")
    def estimate(choice:Choice,db:db_type,user=Depends(current)):
        return quote(db,user.id,choice)

    @api.post("/billing/checkout",dependencies=[Depends(throttle)])
    def checkout(order:Order,db:db_type,user=Depends(current)):
        active=mode()
        lock(db,user.id)
        row=db.get(Contract,user.id)
        check((row.revision if row else 0)==order.version,"Subscription changed. Refresh billing.")
        check(not row or row.mode==active,"Account belongs to a different billing environment.")
        check(not row or row.state in ("idle","ended","active"),"Resolve the existing subscription first.")
        q=quote(db,user.id,order)
        check(q["amount"]==order.amount,"Quote changed. Review the new total.")
        m=db.get(Membership,user.id)
        check(not m or m.source!="grant" or effective(db,user.id)=="Basic","Complimentary access must end before checkout.")
        if not row:
            row=Contract(user_id=user.id,tier=order.tier,cycle=order.cycle,price=q["price"],mode=active,
                         state="idle",options={},revision=0)
            db.add(row)
        if row.state=="active":
            check(active=="sandbox","Use the Stripe portal for plan changes.")
            check((row.tier,row.cycle)!=(order.tier,order.cycle) and not q["coupon"],"Choose another plan without a coupon.")
            row.options=dict(row.options,change=q)
            row.revision+=1
        elif active=="sandbox":
            check(order.payment!="stripe","Use a test outcome.")
            simulated(db,row,now(),q,order.payment=="decline",True)
        else:
            check(order.payment=="stripe","Stripe checkout required.")
            url=gateway.checkout(db,row,user,q)
            db.commit()
            return {"url":url}
        db.commit()
        return describe(row)

    @api.post("/billing/manage",dependencies=[Depends(throttle)])
    def manage(data:Action,db:db_type,user=Depends(current)):
        lock(db,user.id)
        row=db.get(Contract,user.id)
        check(row and row.revision==data.version and row.mode==mode(),"Refresh billing before making changes.")
        action=data.action
        if row.mode=="stripe_test":
            result=gateway.manage(db,row,action)
            db.commit()
            return result
        if action=="retry":
            check(row.state=="past_due","No failed renewal.")
            failed=db.get(Invoice,row.options["failed"])
            failed.state="void"
            simulated(db,row,now())
        else:
            if action=="cancel":
                check(row.state in ("active","past_due"),"No active subscription.")
                if row.state=="past_due":
                    row.state="ended"
                    row.due=None
                    grant(db,row,False)
                else:
                    row.state="ending"
                row.options={}
            elif action=="resume":
                check(row.state=="ending" and row.due>now(),"Cancellation has already taken effect.")
                row.state="active"
            elif action in ("fail_next","recover","undo"):
                check(row.state=="active","Subscription inactive.")
                opts=dict(row.options)
                if action=="undo":
                    opts.pop("change",None)
                else:
                    opts["fail"]=action=="fail_next"
                row.options=opts
            else:
                raise HTTPException(422,"Invalid action.")
            row.revision+=1
        db.commit()
        return describe(row)

    @api.get("/admin/finance")
    def dashboard(db:db_type,user=Depends(finance)):
        active=mode()
        subs=db.scalars(select(Contract).where(Contract.mode==active)).all()
        invoices=[dict(**invoice(i),email=email) for i,email in db.execute(select(Invoice,User.email).join(User,User.id==Invoice.user_id)
            .where(Invoice.mode==active).order_by(Invoice.issued.desc()))]
        return dict(mode=active,records=invoices,
            subscriptions=[dict(**describe(r),email=db.get(User,r.user_id).email) for r in subs],
            coupons=db.scalars(select(Discount).order_by(Discount.expires.desc())).all(),
            events=db.scalars(select(Notice).order_by(Notice.created.desc()).limit(50)).all())

    @api.post("/admin/finance/coupons")
    def coupon(data:Promo,db:db_type,user=Depends(finance)):
        check(not db.get(Discount,data.code),"Code already exists.")
        db.add(Discount(code=data.code,percent=data.percent,tier=data.tier,expires=now()+timedelta(days=data.days),active=True))
        audit(db,user.id,"Coupon created · "+data.code)
        db.commit()
        return {"ok":True}

    @api.put("/admin/finance/coupons/{code}")
    def toggle(code:str,db:db_type,user=Depends(finance)):
        p=db.get(Discount,code,with_for_update=True)
        check(p and p.expires>now(),"Coupon expired or missing.")
        p.active=not p.active
        audit(db,user.id,f"Coupon {code} · enabled {p.active}")
        db.commit()
        return {"ok":True}

    @api.post("/admin/finance/refunds/{iid}",dependencies=[Depends(throttle)])
    def refund(iid:str,request:Refund,db:db_type,user=Depends(finance)):
        i=db.get(Invoice,iid,with_for_update=True)
        check(i and i.mode==mode() and i.state=="paid" and not i.details.get("pending")
              and request.expected==i.refunded and request.cents<=i.amount-i.refunded,"Check the remaining refundable balance.")
        check(i.user_id!=user.id,"Another finance manager must review your refund.",403)
        try:
            hasher.verify(user.password_hash,request.password.get_secret_value())
        except VerifyMismatchError:
            raise HTTPException(403,"Confirm your password.")
        if i.mode=="stripe_test":
            gateway.refund(i,request)
        else:
            i.refunded+=request.cents
        i.details=dict(i.details,refund_notes=i.details.get("refund_notes",[])+[dict(actor=user.id,reason=request.reason,cents=request.cents)])
        audit(db,user.id,f"Refund requested · {iid} · {request.cents} cents")
        db.commit()
        return {"ok":True}

    @api.post("/billing/webhook")
    async def webhook(request:Request,db:db_type):
        from starlette.concurrency import run_in_threadpool
        check(mode()=="stripe_test","Webhook disabled.",404)
        body=await request.body()
        return await run_in_threadpool(gateway.webhook,db,body,request.headers.get("stripe-signature",""))
