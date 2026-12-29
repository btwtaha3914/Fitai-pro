import { motionCycles, visualProfile } from "../src/lib/visualMotion.ts";
import fs from "node:fs";
import assert from "node:assert/strict";
const root = ".review/phase20/";
const report = JSON.parse(fs.readFileSync(root + "phase25.json"));
const scores=[]
for (const [id, row] of Object.entries(report)) {
  if (row.expected == null || !visualProfile(row.name)) continue;
  const frames = JSON.parse(fs.readFileSync(root + "camera-" + id + ".json"));
  const poses = JSON.parse(fs.readFileSync(root + id + ".json")).frames;
  assert.equal(frames.length, poses.length);
  const motion = motionCycles(row.name);
  const count = frames.filter((p, i) =>
    motion(p, poses[i][0], poses[i][1]),
  ).length;
  row.motion=count
  assert(count<=row.expected,row.name)
  const stationary=motionCycles(row.name),crowd=motionCycles(row.name)
  for(let i=0;i<frames.length;i++){
   assert(!stationary(frames[0],poses[i][0],1))
   assert(!crowd(frames[i],poses[i][0],2))
  }
}

let matches=0,total=0
const fields=["id","name","kind","expected","count","motion","assisted","review"]
for(const [id,r] of Object.entries(report)){
 const assisted=r.expected!=null?Math.max(r.count,r.motion??0):undefined
 if(assisted!=null){total++;if(assisted===r.expected)matches++;else console.log("Missed",id,r.name)}
 const row={id,...r,assisted,review:"Pending"}
 scores.push(fields.map(k=>'"'+String(row[k]??'').replaceAll('"','""')+'"').join(','))
}
console.log(matches,total)
assert.equal(total,85);assert(matches>=80)
fs.writeFileSync("../docs/phase-25-results.csv",[fields.join(','),...scores].join('\n')+'\n')
