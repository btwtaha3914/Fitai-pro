import {chromium} from 'playwright'
import fs from 'node:fs'
const b=await chromium.launch({channel:"msedge"}),baseURL="http://127.0.0.1:3100",reports=[]
try{
for(const [email,paths] of [[null,["/","/pricing","/anatomy","/resources","/about","/login","/register","/exercises"]],[process.env.QA_OWNER,["","/ai-fitness-coach","/workout-plans","/live-workout","/exercise-library","/muscle-anatomy","/nutrition","/progress","/community","/profile-settings","/billing"].map(x=>"/dashboard"+x)],[process.env.QA_CLIENT,["/dashboard/admin"]],[process.env.QA_STAFF,["/dashboard/business"]]]){
const p=await b.newPage({baseURL,reducedMotion:"reduce"})
if(email)await p.request.post("/api/v1/login",{headers:{origin:baseURL},data:{email,password:process.env.QA_PASS}})
for(const path of paths){
const r=await p.goto(path,{waitUntil:"domcontentloaded",timeout:25000})
await p.waitForTimeout(900)
if(path.endsWith("fitness-coach"))await p.locator(".formLab>summary").click()
await p.addScriptTag({path:"node_modules/axe-core/axe.min.js"})
const issues=await p.evaluate(async()=>{const result=await axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}});return result.violations.map(v=>[v.id,v.nodes.length,v.nodes.slice(0,3).map(n=>n.target)])})
reports.push({path,status:r.status(),url:new URL(p.url()).pathname,issues})
fs.writeFileSync(".review/axe.json",JSON.stringify(reports))
console.log(path,r.status(),issues.map(i=>i[0]).join(","))
}
await p.close()
}
}finally{await b.close()}