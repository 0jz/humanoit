import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {toes} from '../../src/extremities/controls.js'
import {beds} from '../../src/extremities/nails.js'
import {syncToePlates,disposeToePlates} from '../../src/extremities/toe-plates.js'

// Uniform grids on ten flat nail beds, with one joint per grid.
function fixture(){
  const body={engine:'epic',anchor:[],jointNames:[],jointBase:[],jointRotation:[],offsets:[],jointIds:[],nailMask:[]}
  for(const sign of [1,-1])for(const toe of toes){
    const id=body.jointNames.length
    body.jointNames.push(toe+'_02_'+(sign===1?'l':'r'))
    body.jointBase.push(0,0,0)
    body.jointRotation.push(0,0,0,1)
    const [lo,hi,x,r]=beds[toe+'_02']
    for(const u of [-.6,0,.6])for(const v of [-.5,0,.5]){
      body.anchor.push(sign*(lo+(v+1)*(hi-lo)*.5)*.001,0,(x*sign+u*r)*.001)
      body.offsets.push(body.jointIds.length)
      body.jointIds.push(id)
      body.nailMask.push(1)
    }
  }
  const mesh=new T.Mesh()
  const m={restPositions:body.anchor,positions:body.anchor,digits:{toePlates:100}}
  function sync(look){
    syncToePlates({body,mesh,m,look})
    return mesh.children[0].children
  }
  return {sync,mesh,m}
}

test('local tone follows skin on the plate and cuticle and keeps geometry and applied polish intact',()=>{
  const {sync,mesh}=fixture()
  const look={skin:'#ce9684',nailTint:0}
  const [left,,,,,right]=sync(look)
  const attr=left.geometry.attributes.color,base=attr.array.slice()
  const untouched=right.geometry.attributes.color.array.slice()
  const toned={...look,footDetail:{left:{lightness:-100}}}
  assert.equal(sync(toned)[0],left)
  for(const i of [0,base.length-3])assert.equal(attr.array[i],base[i]*.5)
  assert.deepEqual(right.geometry.attributes.color.array,untouched)
  const version=attr.version
  sync(toned)
  assert.equal(attr.version,version)
  toned.footDetail.left.saturation=-100
  sync(toned)
  assert.ok(attr.array[0]-attr.array[2]<(base[0]-base[2])*.5)
  const polish={nailTint:100,nailColor:'#624586'}
  sync({...toned,...polish})
  const painted=attr.array.slice(0,3)
  sync({...look,...polish})
  assert.deepEqual(attr.array.slice(0,3),painted)
  sync(look)
  assert.deepEqual(attr.array,base)
  disposeToePlates(mesh)
})

test('a matte finish softens the free margin without darkening the bed or changing positive gloss',()=>{
  const {sync,mesh,m}=fixture()
  const color=gloss=>{
    m.digits.toePlateGloss=gloss
    return sync({skin:'#af735e',nailTint:0})[0].geometry.attributes.color.array.slice()
  }
  const base=color(0),matte=color(-50)
  assert.deepEqual(color(50),base)
  assert.deepEqual(matte.slice(0,3),base.slice(0,3))
  assert.ok(Math.max(...matte)<Math.max(...base))
  disposeToePlates(mesh)
})

test('natural nail margins pick up skin and only the exposed tip turns ivory',()=>{
  const {sync,mesh}=fixture()
  const [plate]=sync({skin:'#ac7967',nailTint:0})
  const {position,color,normal}=plate.geometry.attributes
  // Find the four boundaries of the enamel on the flat synthetic bed.
  const top=Array.from(new Set(plate.geometry.index.array.slice(0,plate.geometry.groups[0].count)))
  const extreme=weight=>top.reduce((a,b)=>weight(a)>weight(b)?a:b)
  const tip=extreme(i=>position.getY(i)),root=extreme(i=>-position.getY(i))
  const sides=[1,-1].map(sign=>extreme(i=>sign*position.getX(i)))
  assert.ok(color.getY(tip)>color.getY(0)*1.5)
  for(const i of [root,...sides]){
    assert.ok(color.getY(i)<color.getY(0))
    assert.ok(normal.getZ(i)>.6)
  }
  const paint={skin:'#ac7967',nailTint:100,nailColor:'#832050'}
  sync(paint)
  const coat=color.array.slice()
  sync({...paint,skin:'#f0decd'})
  for(const i of [tip,root,...sides]){
    assert.deepEqual(color.array.slice(i*3,i*3+3),coat.slice(i*3,i*3+3))
  }
  disposeToePlates(mesh)
})

test('the matte control broadens both enamel and clearcoat highlights',()=>{
  const {sync,mesh,m}=fixture()
  const samples=[-50,-25,0,25,50].map(gloss=>{
    m.digits.toePlateGloss=gloss
    const {roughness,clearcoat,clearcoatRoughness}=sync({nailTint:48})[0].material[0]
    return {roughness,clearcoat,clearcoatRoughness}
  })
  for(let i=1;i<samples.length;i++){
    assert.ok(samples[i].roughness<samples[i-1].roughness)
    assert.ok(samples[i].clearcoatRoughness<samples[i-1].clearcoatRoughness)
    assert.ok(samples[i].clearcoat>=samples[i-1].clearcoat)
  }
  assert.ok(samples[0].clearcoat<.03)
  disposeToePlates(mesh)
})

test('warm contact shading stays in the nail recess and follows the selected foot',()=>{
  const {sync,m,mesh}=fixture()
  const look={skin:'#be9681',nailTint:26}
  const [plate,,,,,other]=sync(look)
  const {position,color}=plate.geometry.attributes
  const original=color.array.slice(),right=other.geometry.attributes.color.array.slice()
  const recess={...look,footDetail:{left:{nailOcclusion:90}}}
  assert.equal(sync(recess)[0],plate)
  let tip=0
  for(let i=1;i<position.count;i++)if(position.getY(i)>position.getY(tip))tip=i
  for(const k of [0,tip*3])assert.deepEqual(color.array.slice(k,k+3),original.slice(k,k+3))
  assert.deepEqual(other.geometry.attributes.color.array,right)
  let shaded=0
  for(let k=0;k<original.length;k+=3){
    if(color.array[k]===original[k])continue
    const r=color.array[k]/original[k],g=color.array[k+1]/original[k+1]
    assert.ok(g<r&&r<1)
    shaded++
  }
  assert.ok(shaded>0&&shaded<position.count)
  sync(look)
  assert.deepEqual(color.array,original)
  m.digits.toePlateFold=-100
  const flat=sync(look)[0].geometry.attributes.color.array.slice()
  assert.deepEqual(sync(recess)[0].geometry.attributes.color.array,flat)
  disposeToePlates(mesh)
})
