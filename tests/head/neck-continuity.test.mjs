import test from 'node:test'
import assert from 'node:assert/strict'
import {rig,read} from '../../scripts/qa/shape.mjs'
import {stateFor} from '../../src/app/runtime.js'
import {calculate,faceSettings} from '../../src/app/models.js'
import {folded} from '../../src/precision/solve/fit.js'

const body=await rig()
await body.enableHead({bytes:await read('public/head/model-v1.bin')})
const {triangles,anchor}=body,neck=[]
for(let i=0;i<triangles.length;i+=3){
 const f=triangles.subarray(i,i+3)
 if(f.every(id=>anchor[3*id+1]<1.51&&anchor[3*id+1]>1.35&&Math.abs(anchor[3*id])<.14))neck.push(...f)
}
for(const pose of ['asianFitted','asianReference','relaxed','a'])test('Neck stays joined on '+pose,()=>{
 const s=stateFor('asian','epic')
 s.pose=pose
 const initial=calculate(body,s),rest=initial.restPositions.slice(),posed=initial.positions.slice()
 s.head={...faceSettings('lena',s.head),neckInfluence:0}
 const result=calculate(body,s)
 assert.deepEqual(result.restJoints,initial.restJoints)
 assert.deepEqual(result.raw,initial.raw)
 assert.equal(folded(neck,rest,result.restPositions),false)
 assert.equal(folded(neck,posed,result.positions),false)
 let drift=0
 for(let i=0;i<rest.length;i+=3){
   // Below the jaw, sample the lower neck, the nape and both shoulders.
   if(anchor[i+1]>1.431&&(anchor[i+1]>1.465||anchor[i+2]>.012))continue
   for(let k=0;k<3;k++)drift=Math.max(drift,Math.abs(rest[i+k]-result.restPositions[i+k]))
 }
 assert.ok(drift<.00001,'Neck drift in mm '+drift*1000)
})
