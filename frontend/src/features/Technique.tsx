const comparison={
 wrist:["Bent wrist","Stacked wrist"],
 row:["Leaning back","Steady torso"],
 arm:["Elbow swings","Elbow stays close"],
 squat:["Heel lifted","Foot planted"],
 plank:["Hips drop","Body in line"]
}
export default function Technique({slug}:{slug:string}){
const kind=slug==="push-up"?"plank":slug.includes("bench-press")?"wrist":slug==="seated-cable-row"?"row":slug.includes("goblet")?"squat":/curl|tricep-extension/.test(slug)&&!slug.includes("leg")?"arm":null
if(!kind)return null
return <div className="compareForm">{[false,true].map((good,i)=>{
 const color=good?"#8bedbf":"#ff9584"
 const shoulder=good?88:113,elbow=good?84:56
 return <figure key={i}><figcaption style={{color}}>{good?"Try":"Avoid"} · {comparison[kind][i]}</figcaption>
 <svg aria-hidden="true" viewBox="0 0 170 110" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="8" stroke="#b4bac6">
 {kind==="wrist"?<>
 <path d="M85 100V48" strokeWidth="20"/>
 <path d={good?"M85 48V24":"M85 48L116 24"} stroke={color} strokeWidth="19"/>
 <circle cx={good?85:116} cy="24" r="14" fill="#17191c" stroke="white" strokeWidth="5"/>
 <path d="M85 6V102" stroke={color} strokeWidth="2" strokeDasharray="3 6"/>
 </>:kind==="row"?<>
 <path d={"M20 94L44 68L88 87L"+shoulder+" 32"}/><circle cx={shoulder+2} cy="16" r="9" fill="#b4bac6"/>
 <path stroke={color} d={"M"+shoulder+" 32L"+(shoulder+16)+" 60H"+(shoulder-20)}/>
 <path d={"M8 68L"+(shoulder-20)+" 60"} strokeWidth="2"/><path d="M88 83V22" stroke="white" strokeWidth="1.5" strokeDasharray="3 4"/>
 </>:kind==="arm"?<>
 <circle cx="92" cy="15" r="9" fill="#b4bac6"/><path d="M92 33V98"/>
 <path d={"M88 34L"+elbow+" 68L"+(elbow-29)+" 47"} stroke={color}/>
 <circle cx={elbow-29} cy="47" r="7" stroke="white" strokeWidth="3"/>
 </>:kind==="squat"?<>
 <path d="M30 99H144" strokeWidth="2"/><circle cx="94" cy="15" r="9" fill="#b4bac6"/>
 <path d="M91 31L59 64L109 59L92 88"/><path d={good?"M80 94H116":"M80 80L116 94"} stroke={color}/>
 </>:<>
 <path d="M12 95H158" strokeWidth="2"/><path d="M43 38V88M142 82V88"/><circle cx="24" cy="31" r="9" fill="#b4bac6"/>
 <path d={good?"M43 38L142 82":"M43 38L93 82L142 82"} stroke={color}/>
 </>}
 </svg></figure>})}</div>
}