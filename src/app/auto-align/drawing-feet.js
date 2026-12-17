import {extent} from '../../math/mesh.js'
import {digitControls} from '../../extremities/controls.js'
import {proportions} from '../../epic/proportions.js'
import {folded} from '../../precision/solve/step.js'
import {supportFeet} from './contact.js'
import {solve} from './solve.js'

const count=32,step=.0025
// Keep the two feet separate even in a symmetric solve. A back projection
// reverses screen left and right. A profile observes their combined depth.
export function footRows(body,positions,height){
  const rows=Array.from({length:count},()=>[Infinity,-Infinity,Infinity,-Infinity,Infinity,-Infinity])
  const t=body.triangles,dy=height*step
  for(let i=0;i<t.length;i++){
    const a=t[i]*3,b=t[i%3===2?i-2:i+1]*3
    const lo=positions[a+1],hi=positions[b+1]
    if(lo>=hi||lo>count*dy)continue
    for(let j=Math.max(1,Math.ceil(lo/dy));j<=count&&j*dy<hi;j++){
      const u=(j*dy-lo)/(hi-lo),row=rows[j-1]
      const x=positions[a]+u*(positions[b]-positions[a])
      const z=-(positions[a+2]+u*(positions[b+2]-positions[a+2]))
      const k=x<0?0:2
      row[k]=Math.min(row[k],x);row[k+1]=Math.max(row[k+1],x)
      row[4]=Math.min(row[4],z);row[5]=Math.max(row[5],z)
    }
  }
  return rows
}

function observations(views){
  const out=[]
  for(const view of views)for(let i=0;i<count;i++){
    const cuts=view.cuts((i+1)*step)
    if(!cuts.length)continue
    if(view.side){
      // A raised far foot can hide the slope of the nearer instep. Weight
      // heel and near-ground toe much more strongly than this envelope.
      out.push([i,4,cuts[0][0],i<5?1.8:i<25?.35:.85],[i,5,cuts.at(-1)[1],i?1:.1])
    }else{
      if(cuts.length!==2||cuts[0][1]>=0||cuts[1][0]<=0)continue
      const edges=cuts.flat()
      if(view.angle==='Back')edges.reverse()
      edges.forEach((x,k)=>out.push([i,k,view.angle==='Back'?-x:x,i<3&&view.angle==='Back'?.25:1]))
    }
  }
  return out
}

function parameters(state,profile,pose){
  const sites=['left','right']
  const params=[]
  const add=(c,values,write,limit)=>{
    params.push({lo:Math.max(-limit,c.min-Math.min(...values)),hi:Math.min(limit,c.max-Math.max(...values)),write})
  }
  for(const id of ['ankleWidth','heelWidth','archWidth','forefootWidth','forefootTaper',
    ...(profile?['ankleDepth','heelDepth','instepFullness','ballDepth']:[]),...(pose?['ankleTurn']:[])]){
    const c=digitControls.find(c=>c.id===id)
    const values=sites.map(k=>state.digits[k]?.[id]??state.digits[id]??0)
    add(c,values,(s,d)=>{
      if(values[0]===values[1]){
        s.digits[id]=+(values[0]+d).toFixed(2)
        for(const side of sites)delete s.digits[side][id]
      }else sites.forEach((side,j)=>{s.digits[side][id]=+(values[j]+d).toFixed(2)})
    },id==='ankleTurn'?10:15)
  }
  if(profile){
    const id='foot'
    const v=state.detail.proportions?.[id]??0
    add(proportions.find(p=>p.id===id),[v],(s,d)=>{s.detail.proportions[id]=+(v+d).toFixed(2)},7)
  }
  return {params,probe:1,iterations:4,refresh:2,penalty:1.15,quantum:.1,
    change(x){
      const digits={...state.digits,left:{...state.digits.left},right:{...state.digits.right}}
      const s={...state,digits,detail:{...state.detail,proportions:{...state.detail.proportions}}}
      params.forEach((p,i)=>{if(x[i])p.write(s,x[i])})
      return s
    }}
}

// A sole can be on the floor while its heel or forefoot is lifted.
// Check both patches independently on each side in the posed mesh.
export function plantedPatches(anchor,positions){
  const floor=[Infinity,Infinity,Infinity,Infinity]
  for(let i=0;i<anchor.length;i+=3){
    if(anchor[i+1]>.08||anchor[i+2]>=0&&anchor[i+2]<=.10)continue
    const k=(anchor[i]<0?2:0)+(anchor[i+2]>0?1:0)
    floor[k]=Math.min(floor[k],positions[i+1])
  }
  return floor.every(y=>y<.004)
}

export async function refineFeet(ctx,state,views,progress,pose=true){
  const obs=observations(views)
  if(obs.filter(([,k])=>k<4).length<count*2)return state
  const model=s=>ctx.fitIdentity(false,s),base=model(state)
  const support=supportFeet(ctx.body,base,views)
  if(!support.planted||!plantedPatches(ctx.body.anchor,base.positions))return state
  const height=extent(base.positions)[1]
  const controls=parameters(state,obs.some(([,k])=>k===4),pose)
  const scores=m=>views.map(v=>v.score(m)),before=scores(base)
  let best=state,gain=0
  controls.valid=(_,m)=>support.valid(m)&&plantedPatches(ctx.body.anchor,m.positions)&&
    !folded(ctx.body.triangles,base.restPositions,m.restPositions,ctx.body.vertexCount)
  controls.observe=(s,m)=>{
    const gains=scores(m).map((value,i)=>value-before[i])
    const total=gains.reduce((a,b)=>a+b,0)
    if(total>gain&&gains.every(v=>v>=0)){best=s;gain=total}
  }
  await solve(controls,s=>{
    const m=model(s),rows=footRows(ctx.body,m.positions,height)
    const residual=obs.map(([i,k,x,w])=>{
      const d=1000*(rows[i][k]-x)
      return Number.isFinite(d)?w*d*Math.sqrt(2/(1+Math.hypot(1,d/10))):0
    })
    return {model:m,residual}
  },()=>progress('Checking foot width, turnout and contact'))
  return best
}
