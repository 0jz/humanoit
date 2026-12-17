import {test} from 'node:test'
import assert from 'node:assert/strict'
import {footRows,plantedPatches,refineFeet} from '../../src/app/auto-align/drawing-feet.js'

// Two independently sized box feet, plus one vertex for the crown.
function boxes(left,right){
  const positions=[],triangles=[]
  for(const [center,width] of [[-.08,right],[.08,left]]){
    const base=positions.length/3
    for(const y of [0,.11])for(const x of [-width,width])for(const z of [-.04,.14])
      positions.push(center+x,y,z)
    for(const [a,b] of [[0,1],[1,3],[3,2],[2,0]])
      triangles.push(base+a,base+b,base+a+4,base+b,base+b+4,base+a+4)
  }
  positions.push(0,1,0)
  return {positions,triangles}
}

test('foot cuts retain each inner and outer edge, plus the sagittal envelope',()=>{
  const box=boxes(.03,.02)
  const rows=footRows(box,box.positions,1)
  assert.deepEqual(rows[0].map(x=>Math.round(x*1000)),[-100,-60,50,110,-140,40])
  assert.deepEqual(rows.at(-1),rows[0])
})

test('heel and forefoot support must hold on both sides',()=>{
  const {positions:p}=boxes(.03,.02)
  assert.ok(plantedPatches(p,p))
  for(const offset of [0,3,24,27]){
    const lifted=p.slice()
    lifted[offset+1]=lifted[offset+7]=.01
    assert.equal(plantedPatches(p,lifted),false)
  }
})

test('mirrored width fit preserves wrist controls, pose and asymmetry, and rejects a conflicting back view',async()=>{
  const state={detail:{proportions:{head:12}},digits:{left:{ankleWidth:2},right:{},wristTurn:8,ankleTurn:-2}}
  const original=structuredClone(state)
  const rotations=[0,0,0,1,0,0,0,1]
  function fitIdentity(_,s){
    const width=side=>.03*(1+(s.digits[side].ankleWidth??s.digits.ankleWidth??0)*.01)
    const {positions}=boxes(width('left'),width('right'))
    return {positions,restPositions:positions,rotations,restRotations:rotations,joints:[.08,.08,0,-.08,.08,0]}
  }
  const {triangles}=boxes(0,0)
  const body={jointNames:['foot_l','foot_r'],triangles,anchor:fitIdentity(false,state).positions,vertexCount:17}
  const ctx={body,fitIdentity}
  const front={angle:'Front',marks:[],cuts:()=>[[-.113,-.047],[.0464,.1136]],score:m=>m.positions[24+6]}
  const back={angle:'Back',marks:[],cuts:()=>[[-.1136,-.0464],[.047,.113]],score:front.score}
  const fit=()=>refineFeet(ctx,state,[front,back],()=>{},false)
  const found=await fit()
  assert.ok(found.digits.right.ankleWidth>5)
  assert.equal(found.digits.left.ankleWidth-found.digits.right.ankleWidth,2)
  assert.equal(found.digits.wristTurn,8)
  assert.equal(found.digits.ankleTurn,-2)
  assert.deepEqual(found.detail,state.detail)
  assert.deepEqual(state,original)
  back.score=m=>1-front.score(m)
  assert.equal(await fit(),state)
})
