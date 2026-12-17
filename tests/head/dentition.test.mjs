import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,BufferAttribute,Vector3} from 'three'
import {buildDentition} from '../../src/head/dentition.js'
import {jawMatrix} from '../../src/head/dental-frame.js'
import {teethControls} from '../../src/head/catalog.js'

test('two independent procedural arches have stable crown and gum ranges',()=>{
  const shape=buildDentition()
  const {arches,positions,colors,indices}=shape
  assert.equal(arches.length,2)
  assert.equal(arches[0].start,0)
  assert.equal(arches[0].end,arches[1].start)
  assert.equal(arches[1].end*3,positions.length)
  assert.equal(positions.length,colors.length)
  assert.equal(indices.length,43376*3)
  assert.ok(colors.every(v=>v>=0&&Number.isFinite(v)))
  const g=new BufferGeometry()
  g.setAttribute('position',new BufferAttribute(positions,3))
  g.setIndex(new BufferAttribute(indices,1))
  g.computeVertexNormals()
  assert.ok(g.attributes.normal.array.every(Number.isFinite))
  for(const {start,gums,end} of arches)assert.ok(start<gums&&gums<end)
  const boundaries=arches.flatMap(a=>[a.gums,a.end])
  for(let i=0;i<indices.length;i+=3){
    const part=boundaries.findIndex(b=>indices[i]<b)
    assert.ok(part>=0)
    assert.equal(boundaries.findIndex(b=>indices[i+1]<b),part)
    assert.equal(boundaries.findIndex(b=>indices[i+2]<b),part)
  }
})

test('every tooth control edits the visible mesh without changing topology',()=>{
  const base=buildDentition()
  for(const {id,min,max} of teethControls){
    const low=buildDentition({[id]:min}),high=buildDentition({[id]:max})
    for(const shape of [low,high]){
      assert.ok(shape.positions.every(Number.isFinite),id)
      assert.deepEqual(shape.indices,base.indices,id)
      assert.deepEqual(shape.arches,base.arches,id)
    }
    assert.ok(high.positions.some((v,i)=>v!==low.positions[i]),id)
  }
  const shifted=buildDentition({lowerShift:1})
  const split=base.arches[1].start*3
  assert.deepEqual(shifted.positions.subarray(0,split),base.positions.subarray(0,split))
})

test('jaw frames carry the lower arch independently of the upper one',()=>{
  const points=[-1,0,-1, 1,0,-1, 0,0,0, -1,-.02,-1, 1,-.02,-1, 0,-.02,0]
  const origin=new Vector3(.01,0,.03)
  for(const [i,ids] of [[0,[0,1,2]],[1,[3,4,5]]]){
    const frame={ids,width:2,depth:1,inverse:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}
    const v=origin.clone().applyMatrix4(jawMatrix(frame,points))
    assert.ok(v.distanceTo(new Vector3(.01,-.02*i,.03))<1e-8)
  }
})
