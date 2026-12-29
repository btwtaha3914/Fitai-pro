import {chromium} from "playwright"
import assert from "node:assert/strict"
const browser=await chromium.launch({channel:"msedge",args:["--autoplay-policy=no-user-gesture-required"]})
const baseURL="http://127.0.0.1:3100"
try{
const p=await browser.newPage({baseURL,viewport:{width:390,height:860},reducedMotion:"reduce"})
p.setDefaultTimeout(24000)
const errors=[]
p.on("pageerror",e=>errors.push(e.message))
p.on("console",m=>{if(m.type()==="error")console.log(m.text().slice(0,110))})
const wall=process.env.CALIBRATION_TEST==='wall'
await p.addInitScript((wall)=>{
 window.lines=[]
 window.speechSynthesis.speak=u=>{window.lines.push(u.text);setTimeout(()=>u.onend?.(),30)}
 navigator.mediaDevices.getUserMedia=async()=>{
 const v=document.createElement("video")
 v.src=wall?"/demos/exercise-ball-wall-squat.mp4":"/demos/barbell-back-squat.mp4"
 v.loop=true;v.muted=true;v.playsInline=true
 await v.play();window.fixture=v
 window.capture=v.captureStream();return window.capture
 }
},wall)
assert.equal((await p.request.post("/api/v1/login",{headers:{origin:baseURL},data:{email:process.env.QA_OWNER,password:process.env.QA_PASS}})).status(),200)
await p.goto("/dashboard/exercise-library")
await p.getByLabel("Search exercises").fill(wall?"Stability Ball Wall Squat":"Barbell Squat")
await p.locator(".exercise").first().click()
const t=p.locator(".bodyTracker").first()
await t.locator("summary").click()
const button=name=>t.getByRole("button",{name})
await button("Next cue").waitFor()
await button("Voice guidance").click()
await button("Read full guide").click()
await p.waitForFunction(()=>window.lines.length>=3)
await button("Stop narration").click()
await button("Start tracking").click()
try{
await t.locator(".angleGrid b").filter({hasText:/°/}).first().waitFor()
await t.locator(".trackMeter output").filter({hasText:/^[1-9]/}).waitFor()
console.log("Squat detection",await t.locator(".trackMeter output").innerText())
const feed=t.locator('video').first()
await feed.evaluate(v=>v.pause())
await t.getByText(/Camera paused/).waitFor()
const frozen=await t.locator('.trackMeter output').innerText()
await p.waitForTimeout(400)
assert.equal(await t.locator('.trackMeter output').innerText(),frozen)
await feed.evaluate(v=>v.play())
await t.getByText(/Camera paused/).waitFor({state:'hidden'})
await button("Activity").click()
await t.locator(".trackMeter output").filter({hasText:/^[1-9].*second/}).waitFor()
await button("Reset count").click()
await t.locator(".trackMeter output").filter({hasText:/^0 seconds/}).waitFor()
await button("Repetitions").click()
await button("Save reference pose").click()
await button("Clear reference").click()
await p.evaluate(()=>{window.fixture.currentTime=0;window.fixture.playbackRate=window.fixture.duration/8})
await button("Capture reference movement").click()
await t.getByText(/Comparing with the closest/).waitFor()
const status=await t.getByText(/Comparing with the closest/).innerText()
console.log(status)
if(wall)assert.match(status,/Personal rep range ready/)
if(status.includes("Personal rep range ready")){
 await t.locator(".trackMeter output").filter({hasText:/^[1-9]/}).waitFor()
 console.log("Personal count",await t.locator(".trackMeter output").innerText())
}else assert.match(status,/Standard counting active/)
await p.waitForTimeout(1200)
await t.scrollIntoViewIfNeeded()
await p.screenshot({path:".review/tracking.jpg"})
console.log(await t.locator("[role=status]").innerText(),await p.evaluate(()=>window.lines.length))
assert(await p.evaluate(()=>window.lines.length>0))
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
await button("Clear reference").click()
await button("right side").click()
const auto=t.getByRole("checkbox",{name:/Count reps automatically/})
await auto.uncheck()
assert(!await auto.isChecked())
await auto.check()
await button("Stop camera").click()
assert(await p.evaluate(()=>window.capture.getVideoTracks().every(t=>t.readyState==="ended")))
await button("Start tracking").click()
await t.locator(".angleGrid").waitFor()
await p.keyboard.press("Escape")
await p.waitForFunction(()=>window.capture.getVideoTracks().every(t=>t.readyState==="ended"))
}catch(e){console.log((await t.innerText().catch(()=>"")).slice(0,650));throw e}
if(!wall){
assert.equal((await p.request.put("/api/v1/plan",{headers:{origin:baseURL},data:{name:"Tracking test",moves:[{id:0,sets:2,reps:8}]}})).status(),200)
await p.goto("/dashboard/live-workout")
await t.locator("summary").click()
await button("Start tracking").click()
await button("Use for set").waitFor()
await button("Stop camera").click()
const measured=parseInt(await t.locator("output").innerText())
await button("Use for set").click()
assert.equal(Number(await p.locator(".live .labRow select").first().inputValue()),measured)
console.log("Set estimate transferred",measured)
await p.locator(".bodyTracker summary").first().waitFor()
await p.goto("/dashboard/ai-fitness-coach")
await p.locator(".formLab>summary").click()
await p.locator(".bodyTracker summary").first().waitFor()
}
assert.deepEqual(errors,[])
console.log("Tracking, voice dispatch, moving and static comparison, cleanup and access passed")
}finally{await browser.close()}