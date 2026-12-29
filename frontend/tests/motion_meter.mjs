import assert from "node:assert/strict"
import fs from "node:fs"
import {motionMeter,consistency,defaultMeasure,referenceRange} from "../src/lib/motionMeter.ts"
const run=(values,range={})=>{
 const meter=motionMeter()
 return values.map((elbow,i)=>meter(elbow===null?undefined:{elbow,hip:0,knee:0},i*130,"Repetitions",range))
}
const rep=[0,0,.1,.6,1.1,1.6,1.7,1.5,.9,.35,.1,0,0,0]
assert.equal(run([...rep,...rep]).filter(x=>x.rep).length,2)
assert.equal(run(Array(100).fill(0)).some(x=>x.rep),false)
assert.equal(run([0,0,1.2,1.5,null,0,0,0]).some(x=>x.rep),false)
const limits=referenceRange(rep.map(elbow=>({elbow,hip:0})))
assert(limits.elbow>1.4)
assert.equal(run(rep,limits).filter(x=>x.rep).length,1)
assert.equal(run(rep.map(x=>x*.4),limits).some(x=>x.rep),false)
const timed=motionMeter(),still={shoulder:0,knee:1,elbow:1}
let n
for(let i=1;i<30;i++)n=timed(still,i*100,"Hold")
assert.equal(n.seconds,2)
for(let i=30;i<65;i++)n=timed({...still,knee:3,elbow:3},i*100,"Hold")
assert.equal(n.seconds,2)
assert.match(n.tip,/paused/)
assert.equal(timed(undefined,6700,"Hold").seconds,2)
const active=motionMeter()
for(let i=0;i<30;i++)n=active(still,i*100,"Activity")
assert.equal(n.seconds,2)
const check=consistency()
for(let i=0;i<3;i++){
 check({knee:1},false,i*2000)
 let x=check({knee:i===2?5:2},true,i*2000+1000)
 if(i===2)assert.match(x,/knee/)
}
const catalog=JSON.parse(fs.readFileSync("src/lib/catalog.json"))
const counts={}
for(const [name,,,,,category] of catalog){
 const kind=defaultMeasure(name,category)
 counts[kind]=(counts[kind]||0)+1
}
assert.equal(catalog.length,1016)
console.log(counts,"Timing, counter, stability, occlusion, reference range and consistency checks passed.")