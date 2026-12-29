import {chromium} from "playwright"
import assert from "node:assert/strict"
import sharp from "sharp"
const b=await chromium.launch({channel:"msedge"})
const baseURL="http://127.0.0.1:3100",errors=[]
const {QA_CLIENT,QA_OWNER,QA_STAFF,QA_PASS}=process.env
const click=(p,name)=>p.locator(".billing").getByRole("button",{name,exact:true}).first().click()
const tab=(p,name)=>p.locator(".bizNav").getByRole("button",{name,exact:true}).click()
async function session(email,width){
 const p=await b.newPage({baseURL,viewport:{width,height:960},reducedMotion:"reduce"})
 p.setDefaultTimeout(14000)
 p.on("pageerror",e=>errors.push(e.message))
 const r=await p.request.post("/api/v1/login",{headers:{origin:baseURL},data:{email,password:QA_PASS}})
 assert.equal(r.status(),200)

 p.on("dialog",d=>d.accept())
 await p.goto(email===QA_OWNER?"/dashboard/billing":"/dashboard/admin#Finance")
 await p.locator(".billing").waitFor()
 return p
}
async function check(p){
 await p.waitForTimeout(350)
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
}
try{
 const p=await b.newPage({baseURL,viewport:{width:390,height:900},reducedMotion:"reduce"})
 p.setDefaultTimeout(12000)
 p.on("dialog",d=>d.accept())
 p.on("pageerror",e=>errors.push(e.message))
 await p.goto("/pricing")
 await p.locator(".priceGrid").waitFor()
 await p.getByRole("button",{name:"Annual",exact:true}).click()
 for(const width of [390,768,960,1024,1440]){
   await p.setViewportSize({width,height:900})
   await check(p)
 }
 await sharp(await p.screenshot()).resize(740).jpeg().toFile(".review/pricing.jpg")
 await p.setViewportSize({width:390,height:900})
 await p.locator('[data-plan="Premium"] .btn').click()
 await p.locator('form a[href^="/login?"]').click()
 await p.locator('input[name="email"]').fill(QA_OWNER)
 await p.locator('input[name="password"]').fill(QA_PASS)
 await p.locator("form .btn").click()
 await p.locator(".billing").waitFor()
 assert.equal(await p.getByRole("button",{name:"Annual",exact:true}).getAttribute("aria-pressed"),"true")
 await click(p,"Review total")
 await check(p)
 await click(p,"Confirm simulated payment")
 await p.getByText("Cancel renewal").waitFor()
 await p.locator(".billLine summary").first().click()
 await Promise.all([p.waitForEvent("download"),click(p,"Receipt")])
 await check(p)
 await p.setViewportSize({width:1440,height:980})
 await p.locator(".billCards button").last().click()
 await click(p,"Review total")
 await click(p,"Schedule change")
 await click(p,"Remove scheduled change")
 await click(p,"Cancel renewal")
 await p.getByText(/Renewal cancelled/).waitFor()
 await click(p,"Resume renewal")
 await p.getByText("Cancel renewal").waitFor()
 await check(p)
 await sharp(await p.screenshot()).resize(760).jpeg().toFile(".review/billing.jpg")
 const f=await session(QA_CLIENT,1440)
 await f.getByLabel("Search invoices").fill(QA_OWNER)
 await f.locator(".billLine summary").first().click()
 await f.locator("[name=reason]").fill("Billing QA")
 await f.locator(".billing [name=password]").fill(QA_PASS)
 await click(f,"Issue test refund")
 await f.locator("summary").filter({hasText:"Refunded"}).first().waitFor()
 await Promise.all([f.waitForEvent("download"),click(f,"Export CSV")])
 await check(f)
 assert.deepEqual(errors,[])
 console.log("Checkout, receipt, plan change, cancel, resume, refund and CSV passed")
}finally{await b.close()}
