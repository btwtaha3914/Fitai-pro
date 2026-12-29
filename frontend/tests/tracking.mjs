import assert from 'node:assert/strict'
import {measure,feedback,counter,profile,nearest,moving} from '../src/lib/tracking.ts'
import fs from 'node:fs'
const p=Array.from({length:33},()=>({x:.4,y:.5,visibility:1}))
p[11].y=.2;p[15].x=.7
assert.equal(measure(p,1,'left').elbow,90)
p[15].visibility=.2
assert.equal(measure(p,1,'left').elbow,undefined)
assert.match(feedback("curl",{shoulder:65}),/drift/)
assert.match(feedback("push",{hip:139}),/hip/)
assert.match(feedback("raise",{elbow:90}),/elbow/)
assert.match(feedback("guide",{hip:100,knee:90},{hip:100,knee:160}),/closed/)
assert.equal(feedback("guide",{}),"")
const tick=counter()
assert.deepEqual([170,90,85,160,162,91,undefined,170].map((v,i)=>tick(v,'knee',i*500)),[false,false,false,true,false,false,false,false])
const frame=x=>({left:{elbow:x,hip:140,knee:166}})
assert.equal(nearest(frame(99).left,'left',[frame(90),frame(150)]).left.elbow,90)
assert(moving(Array.from({length:15},(_,i)=>frame(i*8).left)))
assert(!moving(Array(15).fill(frame(90).left)))
const items=JSON.parse(fs.readFileSync('src/lib/catalog.json'))
const groups=Object.groupBy(items,x=>profile(x[0],x[5]))
console.log(items.length,Object.fromEntries(Object.entries(groups).map(([k,a])=>[k,a.length])))