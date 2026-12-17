import {test} from 'node:test'
import assert from 'node:assert/strict'
import {handTrace,refineHands} from '../../src/app/auto-align/drawing-hands.js'

// A synthetic 2 m figure. The thumb is a separate run only between
// the fingertip and web space, below the wrist. The torso stays central.
function drawing(sign,gap=.01){
  return {cuts(t){
    const y=2*t
    const runs=[[-.15,.15]]
    if(y>=.82)runs.push([.3,.35])
    if(y>=.88&&y<=.94&&gap)runs.push([.28-gap,.30-gap])
    return runs.map(([a,b])=>sign===1?[a,b]:[-b,-a])
  }}
}

test('traces the wrist and visible thumb on both sides without including the hip',()=>{
  const trace=handTrace(drawing(1),1,2,.31,1)
  assert.deepEqual(trace,handTrace(drawing(-1),-1,2,.31,1))
  assert.ok(Math.abs(trace.tip-.82)<=trace.step)
  assert.ok(Math.abs(trace.thumb-.88)<=trace.step)
  assert.ok(trace.rows.every(r=>r.lo>.25&&r.hi===.35))
  assert.ok(trace.rows.some(r=>r.thumb===.29&&r.finger===.30))
})

test('rejects a missing, subpixel, or interrupted thumb observation',()=>{
  assert.equal(handTrace(drawing(1,0),1,2,.31,1),undefined)
  assert.equal(handTrace(drawing(1,.001),1,2,.31,1),undefined)
  const interrupted={cuts:t=>t>.48&&t<.49?[]:drawing(1).cuts(t)}
  assert.equal(handTrace(interrupted,1,2,.31,1),undefined)
})

test('profile overlap and hidden thumbs cannot drive hand pose',async()=>{
  const state={angles:{hand_l:[18,1,2]},digits:{left:{thumbBase:10},right:{}}}
  const ctx={body:{jointNames:['hand_l','hand_r']},fitIdentity:()=>({
    positions:[0,0,0,0,2,0],joints:[.31,1,0,-.31,1,0]
  })}
  const views=[{angle:'Front',...drawing(1,0)},{angle:'Side',side:true,cuts:()=>assert.fail('profile queried')}]
  assert.equal(await refineHands(ctx,state,views,()=>{}),state)
})

test('finite differences move the projected digits without overwriting a thumb edit',async()=>{
  const state={angles:{hand_l:[0,0,0],hand_r:[0,0,0]},digits:{left:{thumbBase:10},right:{}}}
  const original=structuredClone(state)
  const body={jointNames:['hand_l','hand_r','thumb_03_l'],anchor:[],triangles:[],
    topology:{offsets:Array(20).fill(0),neighbors:[]},offsets:[0],jointIds:[],weights:[]}
  const xyz=[]
  // Independent rectangles for the wrist, four fingers and thumb.
  function box(lo,hi,y0,y1,owner){
    const start=xyz.length/3
    for(const y of [y0,y1])for(const x of [lo,hi]){
      xyz.push(x,y,0)
      body.anchor.push(.42,1,0)
      body.offsets.push(body.offsets.length)
      body.jointIds.push(owner)
      body.weights.push(1)
    }
    for(const i of [0,2,1,2,3,1])body.triangles.push(start+i)
  }
  box(.3,.35,.94,1.1,0)
  box(.31,.35,.82,.94,0)
  box(.27,.29,.88,.94,2)
  const ctx={body,fitIdentity(_,s){
    const positions=[...xyz,0,2,0]
    // Turning the wrist exposes the inside edge of the index finger.
    for(const i of [12,18])positions[i]-=s.angles.hand_l[0]*.001
    return {positions,joints:[.31,1,0,-.31,1,0]}
  }}
  const front={...drawing(1),angle:'Front',score:m=>1-Math.abs(m.positions[12]-.3)}
  const fit=await refineHands(ctx,state,[front],()=>{})
  assert.deepEqual(state,original)
  assert.equal(fit.digits.left.thumbBase,10)
  assert.equal(fit.digits.thumbBase,undefined)
  assert.deepEqual(fit.angles.hand_l,fit.angles.hand_r)
  assert.ok(front.score(ctx.fitIdentity(false,fit))>front.score(ctx.fitIdentity(false,state)))
  const side={side:true,angle:'Side',score:m=>m.positions[12]}
  assert.equal(await refineHands(ctx,state,[front,side],()=>{}),state)
})
