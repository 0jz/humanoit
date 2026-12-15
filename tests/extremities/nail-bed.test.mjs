import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {bedHeight,bedTriangles,fitBedRim} from '../../src/extremities/nail-bed.js'

test('rim projection follows just the selected nail in its fitted frame',()=>{
  const foot={triangles:[0,1,2, 3,4,5]},maps=[{mask:[0]},{mask:[4]}]
  bedTriangles(foot,maps)
  assert.deepEqual(maps[0].faces,[0,1,2])
  assert.deepEqual(maps[1].faces,[3,4,5])
  const x=new Vector3(0,1,0),y=new Vector3(0,0,1),z=new Vector3(1,0,0)
  const positions=[1,0,0, 1.001,.01,0, 1.002,0,.01, 2,0,0, 2,.01,0, 2,0,.01]
  const height=bedHeight(maps[0].faces,positions,new Vector3(1,0,0),x,y,z)
  assert.ok(Math.abs(height(.002,.003)-.0008)<1e-9)
  assert.equal(height(.01,.01),-Infinity)
  assert.equal(bedHeight([],positions),null)
})

test('nail shoulder corrects recessed regions smoothly with a finite lift limit',()=>{
  const ring=[0,0,0,1,0,0,2,0,0,3,0,0,4,0,0,5,0,0]
  assert.deepEqual(fitBedRim(ring,6,0,()=>-.01),[0,0,0,0,0,0])
  const lift=fitBedRim(ring,6,0,x=>x===0?.1:-Infinity)
  assert.ok(lift[0]>lift[1]&&lift[1]>0&&lift[1]===lift[5]&&lift[3]===0)
  assert.ok(lift.every(v=>v>=0&&v<=.00048))
})
