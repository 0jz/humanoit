import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Quaternion} from 'three'
import {wearSilverSet,addGarmentPreset} from '../../src/clothing/atelier.js'
import {surfaceFamily,supportsTool} from '../../src/clothing/definitions.js'
import {addGarment,createGarment,createWardrobe,duplicateGarment,editRegion,normalizeWardrobe,packWardrobe} from '../../src/clothing/wardrobe.js'
import {createLayer} from '../../src/clothing/layers.js'
import {jewelryDesign} from '../../src/clothing/jewelry-design.js'
import {fingers,toes} from '../../src/extremities/controls.js'
import {previewOutfit} from '../../src/motion/preview-input.js'

test('silver set adds four independent layers in one operation and survives a project round trip',()=>{
  const state={look:{clothing:false}}
  const top=addGarmentPreset(state,'sandTop')
  wearSilverSet(state)
  const w=state.wardrobe
  assert.deepEqual(w.items.map(i=>[i.type,i.side,i.digit]),[
    ['diamondCuff','right',undefined],['railCuff','left',undefined],
    ['silverStack','right','bigtoe'],['silverRing','right','indextoe'],['sandTop','both',undefined]
  ])
  assert.equal(w.items.at(-1),top)
  const ring=duplicateGarment(w,w.items[3].id)
  ring.side='both'
  ring.digit='pinky'
  editRegion(ring,'whole','fit','clearance',.43)
  editRegion(ring,'whole','material','color','#ffaa33')
  assert.deepEqual(normalizeWardrobe(packWardrobe(w)),w)
  assert.deepEqual(previewOutfit(state).items,[top])
  assert.equal(surfaceFamily(ring),'jewelry')
  assert.ok(supportsTool(ring,'select'))
  assert.ok(!supportsTool(ring,'pull'))
  assert.equal(createGarment('silverRing',{digit:'constructor'}).digit,'indextoe')
  while(w.items.length<30)addGarment(w,'ribbon')
  assert.throws(()=>wearSilverSet(state),/32 garments/)
  assert.equal(w.items.length,30)
})

test('stack has four closed, separated bands with real inner and outer walls',()=>{
  const {points,faces}=jewelryDesign('silverStack')
  const edges=new Map(),ranges=new Map()
  for(let i=0;i<faces.length;i+=3){
    for(let j=0;j<3;j++){
      const a=faces[i+j],b=faces[i+(j+1)%3],key=Math.min(a,b)+':'+Math.max(a,b)
      edges.set(key,(edges.get(key)??0)+1)
      const [,y,h]=points[a],band=Math.floor(y*84/31+2)
      const r=ranges.get(band)??[Infinity,-Infinity]
      ranges.set(band,[Math.min(h,r[0]),Math.max(h,r[1])])
      assert.equal(band,Math.floor(points[b][1]*84/31+2))
    }
  }
  assert.equal(ranges.size,4)
  for(const [inner,outer] of ranges.values())assert.ok(outer-inner>.08)
  for(const n of edges.values())assert.equal(n,2)
})

// Two mirrored sets of cylindrical skin sections with different radii.
// A finger and its neighbours exercise the same skin ownership as the editor.
function fixture(){
  const jointNames=[],joints=[],rotations=[],positions=[],jointIds=[],neighbors=[]
  function joint(name,x,y,z){
    joints.push(x,y,z)
    rotations.push(0,0,0,1)
    return jointNames.push(name)-1
  }
  for(const sign of [1,-1]){
    const side=sign>0?'_l':'_r'
    for(const [i,digit] of [...fingers,...toes].entries()){
      const x=sign*((i<5?.46:.10)+.026*(i%5)),y=i<5?1:.02
      const root=joint(digit+(digit==='thumb'?'_02':'_01')+side,x,y,0)
      joint(digit+(digit==='thumb'?'_03':'_02')+side,x,y,.03)
      const radius=sign>0?.008:.010
      for(let k=0;k<32;k++){
        const angle=k*Math.PI/16
        for(const z of [0,.06]){
          positions.push(x+radius*Math.cos(angle),y+radius*Math.sin(angle),z)
          jointIds.push(root)
          neighbors.push(neighbors.length+(z?-1:1))
        }
      }
    }
  }
  const offsets=Array.from({length:jointIds.length+1},(_,i)=>i)
  const body={anchor:positions,jointNames,offsets,jointIds,weights:jointIds.map(()=>1),topology:{offsets,neighbors}}
  return {body,frame:{positions,joints,rotations,restPositions:positions,restJoints:joints,restRotations:rotations}}
}

test('each digit fits independently on both sides and follows joint rotation without resizing',()=>{
  const {body,frame}=fixture()
  const item=createGarment('silverRing',{side:'both'})
  const layer=createLayer(body,item,frame,0,()=>frame)
  for(const digit of [...fingers,...toes]){
    item.digit=digit
    layer.update(frame,item)
    const [left,right]=layer.group.children
    assert.ok(left.geometry.boundingSphere.radius<right.geometry.boundingSphere.radius)
    for(const mesh of [left,right]){
      assert.equal(mesh.userData.jewelryJoint,digit+(digit==='thumb'?'_02_':'_01_')+mesh.userData.side[0])
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
      assert.equal(layer.pick({object:mesh,face:{a:0}}).region,'whole')
    }
    const before=right.geometry.attributes.position.array.slice(),rotations=frame.rotations.slice()
    const q=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),1.1)
    q.toArray(rotations,right.joint*4)
    layer.update({...frame,rotations,positions:frame.positions.map(()=>0)},item)
    assert.ok(right.quaternion.angleTo(q)<1e-7)
    assert.deepEqual(right.geometry.attributes.position.array,before)
  }
  item.side='left'
  layer.update(frame,item)
  assert.equal(layer.group.children.length,1)
  layer.dispose()
  assert.equal(layer.group.children.length,0)
})

test('rounding the crown keeps the bore fixed and metal depth is in millimetres',()=>{
  const {body,frame}=fixture()
  const item=createGarment('silverRing',{digit:'index',side:'left'})
  const layer=createLayer(body,item,frame,0,()=>frame)
  function section(roundness,thickness){
    editRegion(item,'whole','fit','roundness',roundness)
    editRegion(item,'whole','fit','thickness',thickness)
    layer.update(frame,item)
    const p=layer.group.children[0].geometry.attributes.position
    const depths=[]
    for(let i=0;i<p.count;i+=32){
      const at=j=>1000*Math.hypot(p.getX(i+j),p.getY(i+j))
      depths.push({bore:at(24),crown:at(8),edge:at(4)})
    }
    const average=k=>depths.reduce((n,d)=>n+d[k],0)/depths.length
    return {bore:average('bore'),crown:average('crown'),edge:average('edge')}
  }
  const flat=section(0,1.75),round=section(100,1.75),thick=section(100,2.5)
  assert.ok(round.crown-round.edge>flat.crown-flat.edge+.12)
  assert.ok(Math.abs(round.crown-round.bore-1.75)<.002)
  assert.ok(Math.abs(thick.crown-thick.bore-2.5)<.002)
  assert.ok(Math.abs(thick.bore-flat.bore)<.001)
  layer.dispose()
})

test('different package revisions on the same layer rebuild geometry and contact patterns',()=>{
  const {body,frame}=fixture()
  const item=createGarment('accessory',{side:'left'})
  const layer=createLayer(body,item,frame,0,()=>frame)
  layer.update(frame,item)
  const original=layer.group.children[0],key=layer.group.accessoryKey
  const updated=structuredClone(item)
  updated.accessory.version++
  updated.accessory.design.paths.push({points:[[-24,0],[0,22],[24,0]],width:5})
  layer.update(frame,updated)
  const mesh=layer.group.children[0]
  assert.notEqual(layer.group.accessoryKey,key)
  assert.notEqual(mesh,original)
  assert.equal(original.parent,null)
  assert.ok(mesh.geometry.attributes.position.count>original.geometry.attributes.position.count)
  assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
  layer.update(frame,structuredClone(updated))
  assert.equal(layer.group.children[0],mesh)
  layer.dispose()
})
