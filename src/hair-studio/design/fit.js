import {smooth} from '../../portrait/surface.js'
import {library} from './library.js'
import {designSchema} from './schema.js'

// Cheap orthographic envelope of lock centerlines plus approximate radii.
// Compare signed left/right errors separately. Never infer Z from front X.
function errors(locks,rows,axis){
  return rows.map(([y,left,right])=>{
    let lo=Infinity,hi=-Infinity
    for(const {points,width,depth} of locks){
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i]
        if((a[1]-y)*(b[1]-y)>0)continue
        const t=(y-a[1])/(b[1]-a[1]||1)
        const x=a[axis]+t*(b[axis]-a[axis])
        const r=(axis===0?width*.32:depth*.55)*(1-.65*smooth(.62,1,(i-1+t)/(points.length-1)))
        lo=Math.min(lo,x-r);hi=Math.max(hi,x+r)
      }
    }
    // When only one side reaches this row, don't drag the last lock
    // across the face to compensate for an absent opposite edge.
    if(!isFinite(lo))return [y,null,null]
    return [y,left<0&&lo>=0?null:lo-left,right>0&&hi<=0?null:hi-right]
  })
}
const loss=rows=>rows.reduce((s,[,l,r])=>s+((l===null?50:Math.abs(l))+(r===null?50:Math.abs(r))),0)/(2*rows.length||1)
const round=n=>Math.round(n*10)/10
function summary(rows){
  return {meanMm:round(loss(rows)),uncovered:rows.filter(r=>r[1]===null||r[2]===null).length,
    rows:rows.map(row=>row.map(v=>v===null?v:round(v)))}
}
function fitAxis(locks,rows,axis,fixed){
  const before=errors(locks,rows,axis)
  let current=before
  if(rows.length){
    // Smooth local changes over neighbouring stations. Keep the other view
    // invariant, preserve root points and never move explicit custom paths.
    const movable=locks.filter(l=>!fixed.has(l.name)).flatMap(l=>l.points.slice(1))
    const original=movable.map(p=>p[axis])
    for(let pass=0;pass<8;pass++){
      const prev=movable.map(p=>p[axis])
      for(let i=0;i<movable.length;i++){
        const p=movable[i],v=p[axis]
        let shift=0,total=0
        for(const [y,l,r] of current){
          if((v<0?l:r)===null)continue
          const w=Math.exp(-(((y-p[1])/36)**2))
          shift+=w*(v<0?l:r);total+=w
        }
        const k=smooth(30,88,Math.abs(v))*(1-smooth(80,115,p[1]))
        const delta=v-original[i]-.78*k*shift/(.08+total)
        const lower=p[1]>-80?-10:-34
        p[axis]=original[i]+Math.sign(v)*Math.max(lower,Math.min(36,delta*Math.sign(v)))
      }
      const next=errors(locks,rows,axis)
      if(loss(next)>=loss(current)){
        movable.forEach((p,i)=>{p[axis]=prev[i]})
        break
      }
      current=next
    }
  }
  return {before:summary(before),after:summary(current)}
}
export function designHair(input){
  const spec=designSchema.parse(input)
  const {name=spec.family,seed=17,color='#694636',rootColor='#30201d',accent='#a37352',omit=[],locks:custom=[]}=spec
  const fixed=new Set(custom.map(l=>l.name))
  const base=library(spec)
  if(omit.some(k=>!base.some(l=>l.name===k)))throw Error('Unknown omitted lock. Inspect the group list first.')
  const locks=base.filter(l=>!omit.includes(l.name)&&!fixed.has(l.name)).concat(custom)
  const front=fitAxis(locks,spec.front??[],0,fixed)
  const profile=fitAxis(locks,spec.profile??[],2,fixed)
  return {recipe:{name,seed,color,rootColor,accent,version:1,locks},front,profile}
}
export function finishDesign(groom,spec){
  Object.assign(groom,{width:spec.width??42,gloss:spec.gloss??31,tipFullness:spec.tipFullness??43,rootFade:10,strandDepth:spec.strandDepth??62,frizz:spec.frizz??6,
    strandChroma:25,rootFeather:19,stiffness:86,damping:32})
}
