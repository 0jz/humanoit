import {extent} from '../../math/mesh.js'
import {digitSurface} from '../../extremities/measure.js'
import {solve} from './solve.js'
import {improvesOutline} from './silhouette.js'

// On a turnaround the hand is the detached run outside the hip. A thumb
// can appear as a shorter, separate run inside the four fingers. The
// profile usually hides this gap and must not vote on the gesture.
export function handTrace(view,sign,height,x,y){
  const rows=[]
  const step=height/500
  for(let i=-65;i<=16;i++){
    const level=y+i*step
    const runs=view.cuts(level/height).map(([a,b])=>sign>0?[a,b]:[-b,-a])
      .filter(([a,b])=>a>x-height*.057&&b<x+height*.093).sort(([a],[b])=>a-b)
    if(!runs.length)continue
    const [lo,edge]=runs[0],hi=runs.at(-1)[1]
    const split=runs.length>1&&runs[1][0]-edge>.002&&edge-lo<(hi-lo)*.47&&i<-10&&i>-39
    rows.push({y:level,lo,hi,...(split&&{thumb:edge,finger:runs[1][0]})})
  }
  if(rows.length<40||rows[0].y<y-height*.12||rows[0].y>y-height*.066)return
  // Do not bridge missing runs across a cropped or obscured palm.
  if(rows.some((r,i)=>Math.abs(r.y-rows[0].y-step*i)>step*.1))return
  const gap=rows.filter(r=>r.finger!=null)
  if(gap.length<3)return
  return {rows,tip:rows[0].y,thumb:gap[0].y,step}
}

function handSections(body,side){
  const thumb=new Set(digitSurface(body,'Hands',side,'thumb').vertices)
  const edges=[],sign=side==='left'?1:-1
  const {anchor,triangles}=body
  for(let i=0;i<triangles.length;i++){
    const a=triangles[i],b=triangles[i%3===2?i-2:i+1]
    if(sign*anchor[a*3]<.32||anchor[a*3+1]<.8)continue
    edges.push(3*a,3*b,thumb.has(a)&&thumb.has(b)?1:0)
  }
  return (p,{rows,step,tip})=>{
    const cuts=rows.map(()=>({lo:Infinity,hi:-Infinity,thumb:-Infinity,finger:Infinity}))
    let end=Infinity,thumbEnd=Infinity
    for(let k=0;k<edges.length;k+=3){
      const a=edges[k],b=edges[k+1],thumb=edges[k+2],u=p[a+1],v=p[b+1]
      if(v<=u)continue
      end=Math.min(end,u)
      if(thumb)thumbEnd=Math.min(thumbEnd,u)
      for(let j=Math.max(0,Math.floor((u-tip)/step));j<rows.length&&rows[j].y<v;j++){
        if(rows[j].y<u)continue
        const x=sign*(p[a]+(p[b]-p[a])*(rows[j].y-u)/(v-u))
        const r=cuts[j]
        r.lo=Math.min(r.lo,x);r.hi=Math.max(r.hi,x)
        if(thumb)r.thumb=Math.max(r.thumb,x)
        else r.finger=Math.min(r.finger,x)
      }
    }
    return {cuts,end,thumbEnd}
  }
}

function controls(state){
  // These are changes from the standing solve. A partly turned wrist
  // exposes the thumb gap to the first numerical derivative. Keep any
  // existing global or per-side digit edits untouched.
  const params=[
    ['hand',0,-8,40,2,22],['lowerarm',1,-2,2,.25],
    ['hand',1,-12,12,1],['hand',2,-10,10,.6],
    ['thumbSpread',null,-14,22,1.5],['thumbBase',null,-12,20,1.5],
    ['indexMcp',null,-7,10,1],['middleMcp',null,-8,10,1],
    ['ringMcp',null,-8,10,1],['pinkyMcp',null,-12,6,1]
  ].filter(([name,axis])=>axis!=null||[state.digits,state.digits.left,state.digits.right].every(d=>d?.[name]==null))
    .map(([name,axis,lo,hi,unit,start=0])=>({name,axis,unit,lo:lo/unit,hi:hi/unit,start:start/unit}))
  return {params,initial:params.map(p=>p.start),probe:1,penalty:.32,iterations:6,refresh:2,quantum:.1,change(x){
    const angles=structuredClone(state.angles),digits={...state.digits}
    params.forEach(({name,axis,unit},i)=>{
      const d=x[i]*unit
      if(axis==null){if(d)digits[name]=+d.toFixed(2)}
      else for(const tag of ['_l','_r']){
        const a=angles[name+tag]??=[0,0,0]
        a[axis]=+(a[axis]+d).toFixed(2)
      }
    })
    return {...state,angles,digits}
  }}
}

export async function refineHands(ctx,state,views,progress){
  const {body}=ctx,model=s=>ctx.fitIdentity(false,s),base=model(state)
  const height=extent(base.positions)[1],traces=[]
  for(const sign of [-1,1]){
    const hand=body.jointNames.indexOf(sign>0?'hand_l':'hand_r')*3
    if(hand<0)continue
    let measure
    for(const v of views)if(!v.side){
      const trace=handTrace(v,v.angle==='Back'?-sign:sign,height,sign*base.joints[hand],base.joints[hand+1])
      if(trace){
        measure??=handSections(body,sign>0?'left':'right')
        traces.push({measure,trace})
      }
    }
  }
  if(!traces.length)return state
  const score=m=>views.map(v=>v.score(m)),before=score(base)
  function evaluate(s){
    const m=model(s),residual=[]
    for(const {measure,trace} of traces){
      const {cuts,end,thumbEnd}=measure(m.positions,trace)
      residual.push((end-trace.tip)*1800,(thumbEnd-trace.thumb)*1550)
      trace.rows.forEach((r,i)=>{
        const section=cuts[i]
        for(const key of ['lo','hi','thumb','finger']){
          if(r[key]==null)continue
          const d=section[key]-r[key]
          residual.push(Number.isFinite(d)?d*1000/Math.sqrt(Math.hypot(1,d/.016)):0)
        }
      })
    }
    return {model:m,residual}
  }
  const fit=controls(state)
  let best=state
  const baseline=evaluate(state).residual.reduce((total,v)=>total+v*v,0)
  fit.observe=(s,m,_,cost)=>{
    if(cost>=baseline)return
    const after=score(m)
    if(improvesOutline(before,after))best=s
  }
  await solve(fit,evaluate,()=>progress('Fitting wrists, thumbs and fingertips'))
  return best
}
