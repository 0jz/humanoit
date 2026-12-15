import {test} from 'node:test'
import assert from 'node:assert/strict'
import {garmentInput,solveGarments,weld} from '../../src/clothing/nedo.js'
import {bodyColliders} from '../../src/clothing/cloth-contact.js'
import {createGarment} from '../../src/clothing/wardrobe.js'

const triangle=new Float32Array([0,0,0,1,0,0,0,1,0])
const body={anchor:triangle,triangles:[0,1,2]}
const pattern={positions:new Float32Array([...triangle,0,0,0]),pins:[3,0],seams:[[0,3]],indices:[0,1,2],groups:[]}
const item=createGarment('skirt')

test('sewn particles and animated pins use one solver index and preserve both drawing vertices',()=>{
  const poses=[pattern.positions,pattern.positions.map(x=>x+.25)]
  const {input,maps}=garmentInput(body,[triangle,triangle],[{pattern,poses,item}])
  assert.deepEqual([...maps[0]],[0,1,2,0])
  assert.deepEqual(input.pins,[0])
  assert.deepEqual([...new Float32Array(Uint8Array.from(Buffer.from(input.targets,'base64')).buffer)],[0,0,0,.25,.25,.25])
  assert.equal(weld({...pattern,seams:[[0,3,{strength:0}]]}).groups.length,4)
})

test('multiple pattern garments share one collision scene with distinct attachment indices',()=>{
  const part={pattern,item,poses:[pattern.positions]}
  const {input}=garmentInput(body,[triangle],[part,part])
  assert.deepEqual(input.indices,[0,1,2,3,4,5])
  assert.deepEqual(input.pins,[0,3])
  assert.deepEqual(input.bodyIndices,[0,1,2])
})

test('missing GPU backend reports an error without attempting another solve',async t=>{
  const calls=[]
  t.mock.method(globalThis,'fetch',async path=>{
    calls.push(path)
    return Response.json({error:'Metal unavailable'},{status:503})
  })
  await assert.rejects(solveGarments({input:{}}),/Metal unavailable/)
  assert.deepEqual(calls,['/api/clothing/nedo/garment'])
})

test('in-place body updates refit the same collision tree',()=>{
  const frame={positions:triangle.slice()}
  const tree=bodyColliders(body,frame)[0].tree
  assert.ok(tree.closest(.1,.1,0,.01))
  for(let i=2;i<9;i+=3)frame.positions[i]=1
  assert.equal(bodyColliders(body,frame)[0].tree,tree)
  assert.ok(!tree.closest(.1,.1,0,.01))
  assert.ok(tree.closest(.1,.1,1,.01))
})
