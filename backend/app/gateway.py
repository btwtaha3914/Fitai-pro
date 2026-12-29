"""Stripe test mode only. Never trust redirect query parameters for entitlements."""
from datetime import UTC,datetime
import re
import httpx
import stripe
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from .db import settings
from .billing import Contract,Invoice,Notice,check,grant,lock,mode,now


def call(path,fields=None,key=None):
    check(mode()=="stripe_test","Stripe test mode is disabled.")
    headers={"Authorization":"Bearer "+settings.stripe_secret_key,"Stripe-Version":"2024-06-20"}
    if key:
        headers["Idempotency-Key"]=key
    try:
        response=httpx.request("POST" if fields is not None else "GET","https://api.stripe.com/v1/"+path,
                               headers=headers,data=fields,timeout=12)
        response.raise_for_status()
        obj=response.json()
    except (httpx.HTTPError,ValueError):
        raise HTTPException(502,"Stripe test request failed. Check provider settings and retry.") from None
    check(not obj.get("livemode"),"Unexpected live response.",403)
    return obj


def page():
    return settings.app_origin.rstrip("/")+"/dashboard/billing"


def checkout(db,row,user,q):
    price=settings.stripe_prices.get(q["tier"]+"."+q["cycle"],"")
    check(re.fullmatch("price_[A-Za-z0-9]+",price),"Map this plan to a Stripe test price first.",422)
    p=call("prices/"+price)
    interval="year" if q["cycle"]=="annual" else "month"
    check(p["active"] and p["currency"]=="usd" and p["unit_amount"]==q["price"] and p["recurring"]["interval"]==interval
          and p["recurring"]["interval_count"]==1,"Stripe price does not match this plan.")
    if not row.customer:
        row.customer=call("customers",{"email":user.email,"metadata[fitai_user]":str(user.id)},"fitai-customer-"+str(user.id))["id"]
    prefix=f"fitai-{user.id}-{row.revision}-{price}-{q['coupon']}"
    fields={"mode":"subscription","customer":row.customer,"line_items[0][price]":price,"line_items[0][quantity]":"1",
            "success_url":page()+"?checkout=return","cancel_url":page()+"?checkout=cancel",
            "client_reference_id":str(user.id),"subscription_data[metadata][fitai_user]":str(user.id)}
    if q["coupon"]:
        discount=call("coupons",{"duration":"once","amount_off":str(q["discount"]),"currency":"usd","name":q["coupon"]},prefix+"-discount")
        fields["discounts[0][coupon]"]=discount["id"]
    session=call("checkout/sessions",fields,prefix)
    check(session["url"].startswith("https://checkout.stripe.com/"),"Unexpected checkout destination.")
    row.tier,row.cycle,row.price=q["tier"],q["cycle"],q["price"]
    row.options=dict(session=session["id"],coupon=q["coupon"],first=True)
    row.subscription=None
    row.state="pending"
    row.revision+=1
    return session["url"]


def stamp(value):
    return datetime.fromtimestamp(value,UTC)


def record_invoice(db,row,data):
    if data["customer"]!=row.customer or data.get("subscription")!=row.subscription or data["currency"]!="usd":
        return
    doc=db.get(Invoice,data["id"],with_for_update=True)
    if not doc:
        doc=Invoice(id=data["id"],user_id=row.user_id,mode="stripe_test",tier=row.tier,
                    cycle=row.cycle,issued=stamp(data["created"]),details={})
        db.add(doc)
    check(doc.user_id==row.user_id,"Invoice mismatch.",403)
    paid=data["status"]=="paid"
    doc.amount=data["amount_paid"] if paid else data["amount_due"]
    doc.state="paid" if paid else ("void" if data["status"]=="void" else "failed" if data["attempt_count"] else "open")
    discount=sum(d["amount"] for d in data.get("total_discount_amounts",[]))
    period=next((line["period"] for line in data.get("lines",{}).get("data",[])
                 if line.get("type")=="subscription" and not line.get("proration") and line.get("period")), {})
    doc.details=dict(doc.details,price=data["subtotal"],discount=discount,
        coupon=row.options.get("coupon","") if discount and data.get("billing_reason")=="subscription_create" else "",
        start=stamp(period.get("start",data["period_start"])).isoformat(),end=stamp(period.get("end",data["period_end"])).isoformat(),
        hosted=data.get("hosted_invoice_url"),attempts=data["attempt_count"],intent=data.get("payment_intent"))
    if data.get("charge"):
        charge=call("charges/"+data["charge"])
        doc.refunded=charge["amount_refunded"]
        doc.details=dict(doc.details,receipt=charge.get("receipt_url"))
    db.flush()


def sync(db,row,discard=False):
    if row.state=="pending":
        session=call("checkout/sessions/"+row.options["session"])
        check(session["customer"]==row.customer and session["client_reference_id"]==str(row.user_id),"Checkout mismatch.",403)
        if discard and session["status"]=="open":
            session=call("checkout/sessions/"+session["id"]+"/expire",{},"expire-"+session["id"])
        if session["status"]=="expired":
            row.state="idle"
            row.options={}
            row.revision+=1
            return
        if session["status"]!="complete":
            return
        row.subscription=session["subscription"]
    if not row.subscription:
        return
    sub=call("subscriptions/"+row.subscription)
    check(sub["customer"]==row.customer and sub["metadata"].get("fitai_user")==str(row.user_id),"Subscription mismatch.",403)
    items=sub["items"]["data"]
    check(len(items)==1 and items[0]["quantity"]==1,"Unexpected subscription items.")
    price=items[0]["price"]
    mapping=next((k for k,v in settings.stripe_prices.items() if v==price["id"]),None)
    check(mapping in ("Premium.monthly","Premium.annual","Business.monthly","Business.annual") and price["currency"]=="usd","Unmapped price.")
    row.tier,row.cycle=mapping.split(".")
    row.price=price["unit_amount"]
    row.due=stamp(sub["current_period_end"])
    latest=call("invoices/"+sub["latest_invoice"]) if sub.get("latest_invoice") else None
    if latest:
        record_invoice(db,row,latest)
    paid=bool(latest and latest["status"]=="paid" and sub["status"]=="active" and row.due>now())
    row.state=("ending" if sub["cancel_at_period_end"] else "active") if paid else (
        "ended" if sub["status"] in ("canceled","incomplete_expired") else "past_due")
    row.revision+=1
    if row.state=="ended":
        row.subscription=None
        row.due=None
    grant(db,row,paid)


def manage(db,row,action):
    if action=="portal":
        check(row.customer and row.subscription,"No Stripe subscription.")
        session=call("billing_portal/sessions",{"customer":row.customer,"return_url":page()+"?checkout=return"})
        check(session["url"].startswith("https://billing.stripe.com/"),"Unexpected portal URL.")
        return {"url":session["url"]}
    check(action in ("sync","discard") and (action!="discard" or row.state=="pending"),"Invalid action.")
    sync(db,row,action=="discard")
    return {"state":row.state}


def refund(doc,request):
    intent=doc.details.get("intent")
    check(intent,"No refundable Stripe payment.")
    result=call("refunds",{"payment_intent":intent,"amount":str(request.cents)},
                f"fitai-refund-{doc.id}-{request.expected}-{request.cents}")
    check(result["status"] in ("pending","succeeded"),"Refund could not be confirmed.")
    if result["status"]=="succeeded":
        doc.refunded+=request.cents
    else:
        doc.details=dict(doc.details,pending=result["id"])


def webhook(db,body,signature):
    try:
        event=stripe.Webhook.construct_event(body,signature,settings.stripe_webhook_secret).to_dict()
    except (ValueError,stripe.SignatureVerificationError,KeyError,TypeError):
        raise HTTPException(400,"Invalid event signature.") from None
    check(event.get("livemode") is False,"Test events only.",400)
    kind=event["type"]
    fresh=db.scalar(insert(Notice).values(id=event["id"],kind=kind).on_conflict_do_nothing().returning(Notice.id))
    if not fresh:
        return {"duplicate":True}
    obj=event["data"]["object"]
    if kind in ("refund.updated","refund.failed","charge.refunded"):
        intent=obj.get("payment_intent")
        if intent:
            doc=db.scalar(select(Invoice).where(Invoice.mode=="stripe_test",Invoice.details["intent"].astext==intent).with_for_update())
            if doc:
                charge=call("charges/"+(obj["id"] if kind=="charge.refunded" else obj["charge"]))
                doc.refunded=charge["amount_refunded"]
                if doc.details.get("pending")==obj["id"] and obj["status"]!="pending":
                    doc.details=dict(doc.details,pending=None)
    elif kind.startswith(("checkout.session.","invoice.","customer.subscription.")) and obj.get("customer"):
        uid=db.scalar(select(Contract.user_id).where(Contract.customer==obj["customer"],Contract.mode=="stripe_test"))
        if uid:
            lock(db,uid)
            row=db.get(Contract,uid)
            sync(db,row)
            if kind.startswith("invoice.") and row.subscription and re.fullmatch("in_[a-zA-Z0-9]+",obj["id"]):
                record_invoice(db,row,call("invoices/"+obj["id"]))
    db.commit()
    return {"received":True}
