import {chromium} from "playwright"
import assert from "node:assert/strict"
const b=await chromium.launch({channel:"msedge",args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]})
const baseURL="http://127.0.0.1:3100"
const p=await b.newPage({baseURL,viewport:{width:390,height:900},reducedMotion:"reduce"})
p.setDefaultTimeout(22000)
p.on("pageerror",e=>console.log(e.message))
p.on("console",m=>{if(m.type()==="error")console.log(m.text().slice(0,140))})
try{
for(const origin of ["http://localhost:3100",baseURL]){
const login=await p.request.post("/api/v1/login",{headers:{origin},data:{email:process.env.QA_OWNER,password:process.env.QA_PASS}})
assert.equal(login.status(),200)}
await p.goto("/dashboard/ai-fitness-coach")
await p.locator(".formLab>summary").click()
await p.getByLabel("Training request").fill("chest today")
await p.getByText("Show my exercises",{exact:true}).click()
assert.equal(await p.locator(".formLab select").first().inputValue(),"Chest")
for(const group of ["Chest","Full body","Back","Arms","Shoulders","Legs","Hinge","Home","Core","Cables"]){
await p.locator(".formLab select").first().selectOption(group)
assert.equal(await p.locator(".labTabs button").count(),4)
for(const button of await p.locator(".labTabs button").all()){
await button.click()
await p.locator(".labView video").evaluate(v=>v.play())
}}
console.log("40 exercise placements played")
await p.screenshot({path:".review/form.png"})
await p.getByText("Play with voice",{exact:true}).click()
await p.getByText("Stop lesson").click()
await p.getByText("Use all four").click()
await p.getByText(/Loaded into your planner/).waitFor()
await p.locator(".formLab details:not(.bodyTracker) summary").click()
await p.locator(".formLab input[type=file]").setInputFiles("public/demos/barbell-back-squat.webp")
await p.locator(".formLab details:not(.bodyTracker) p").filter({hasText:/Estimated|Move back|unavailable|Could not/}).waitFor()
console.log(await p.locator(".formLab details:not(.bodyTracker) p").last().textContent())
assert(await p.locator(".formLab details:not(.bodyTracker) canvas").isVisible())
await p.getByText("Start camera").click()
await p.waitForFunction(()=>document.querySelector(".formLab details:not(.bodyTracker) video").srcObject?.active)
await p.waitForFunction(()=>document.querySelector(".formLab details:not(.bodyTracker) canvas").width>10)
await p.getByText("Stop & clear").click()
assert(await p.locator(".formLab details:not(.bodyTracker) video").evaluate(v=>!v.srcObject))
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
for(let i=0;i<2;i++)assert.equal((await p.request.post("/api/v1/history",{headers:{origin:baseURL},data:{seconds:90,plan:{name:"test",moves:[{id:4,sets:2,reps:10}]}}})).status(),201)
await p.goto("/dashboard/community")
await p.getByText("1-day workout streak").waitFor()
await p.getByText("Draft streak post").click()
assert.match(await p.locator(".postBox textarea").inputValue(),/1-day/)
console.log("Sign-in, camera, form, planner and streak checks passed")
}finally{await b.close()}