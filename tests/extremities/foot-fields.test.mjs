import {test} from 'node:test'
import assert from 'node:assert/strict'
import {checkedFootDetail,createFootDetail} from '../../src/extremities/foot-detail.js'

// Small synthetic material patches, in millimetres. No package required.
function patch(points,left,triangles=[],nails=[]){
  const anchor=Float32Array.from(points.flat(),v=>v*.001)
  const body={anchor,triangles,nailMask:Uint8Array.from(points,(_,i)=>nails.includes(i))}
  const buffer=n=>({array:new Float32Array(points.length*n)})
  const attributes={footField:buffer(4),footVein:buffer(4),footStyle:buffer(4),footRelief:buffer(4)}
  const mesh={geometry:{attributes}}
  const layer=createFootDetail({body,mesh,settings:{left}})
  const pressure=new Float32Array(points.length)
  function sample(positions=anchor.slice(),load=0,time=0){
    layer.update({positions,pressure:pressure.fill(load),time})
    const fields=points.map((_,i)=>attributes.footField.array.slice(4*i,4*i+4))
    const ridges=points.map((_,i)=>attributes.footRelief.array[4*i])
    return {fields,ridges,positions}
  }
  return {attributes,layer,anchor,sample}
}

test('vein style uses neutral legacy defaults, validates ranges and clears per-side data',()=>{
  const prior=checkedFootDetail({left:{veins:50}}).left
  assert.deepEqual([prior.pattern,prior.branches,prior.veinRelief,prior.veinColor,prior.tendonFlex],[0,100,100,100,0])
  const {attributes,layer}=patch([[138,44,99],[-138,44,99],[128,240,92],[136,25,200]],
    {pattern:180,branches:-20,veinRelief:125,veinColor:160},[],[3])
  const style=attributes.footStyle
  assert.equal(style.needsUpdate,true)
  assert.deepEqual([...style.array.slice(0,4)],[1,0,1.25,1.5])
  assert.ok(!style.array.slice(4).some(Boolean))
  style.needsUpdate=false
  layer.dispose()
  assert.equal(style.needsUpdate,true)
  assert.ok(!style.array.some(Boolean))
})

test('tip, knuckle and sole warmth can change independently of pigment and contact',()=>{
  const points=[[141,10,207],[140,21,182],[135,3,42]]
  for(const [i,key] of ['tipWarmth','knuckleWarmth','soleWarmth'].entries()){
    const {sample}=patch(points,{warmth:0,[key]:i===2?-90:90})
    const {fields}=sample()
    assert.ok(fields[i][0]*(i===2?-1:1)>.8)
    for(const [j,f] of fields.entries())if(i!==j)assert.ok(Math.abs(f[0])<.1)
    const pressed=sample(undefined,.8,.03).fields
    assert.ok(pressed[i][0]<fields[i][0])
    assert.equal(pressed[i][1],fields[i][1])
    assert.deepEqual(sample(undefined,0,1).fields,fields)
  }
})

test('compressing one toe base activates the matching instep tendon',()=>{
  const {sample,anchor}=patch([[133,37,130],[140,21,174],[199,37,89],[206,21,133],[132,62,89],[171,62,88]],
    {tendonFlex:100})
  const baseline=sample().ridges
  const extension=anchor.slice()
  extension[5]-=.007
  const raised=sample(extension).ridges
  assert.ok(raised[4]>baseline[4]*1.25)
  assert.ok(Math.abs(raised[5]-baseline[5])<.001)
  const flexion=anchor.slice()
  flexion[5]+=.006
  assert.ok(sample(flexion).ridges[4]<baseline[4]*.85)
})

test('relief, strain and vascular shading are invariant to vertex order',()=>{
  const points=[[138,43,145],[144,43,145],[138,43,151],[144,43,151]]
  function run(order){
    const {sample,attributes}=patch(order.map(i=>points[i]),{tendonFlex:90},
      [0,2,1,1,2,3].map(i=>order.indexOf(i)))
    const {positions,fields,ridges}=sample()
    return points.map((_,k)=>{
      const i=order.indexOf(k)
      return [positions.slice(i*3,i*3+3),fields[i],ridges[i],attributes.footVein.array[i*4+3]]
    })
  }
  assert.deepEqual(run([0,1,2,3]),run([3,2,1,0]))
})

test('local lightness and saturation fade up the ankle and exclude nails and the other foot',()=>{
  const points=[[140,20,182],[139,180,0],[140,202,0],[-140,20,182],[140,20,200]]
  const {sample,attributes,layer}=patch(points,{lightness:-50,saturation:25},[],[4])
  sample()
  const field=attributes.footRelief.array
  assert.deepEqual([...field.slice(2,4)],[-.5,.25])
  assert.ok(field[6]>-.5&&field[6]<0)
  assert.ok(field[7]>0&&field[7]<.25)
  assert.ok(!field.slice(8).some(Boolean))
  layer.dispose()
  assert.ok(!field.some(Boolean))
})

test('dorsal padding softens tendon and vein relief without shifting the opposite foot',()=>{
  const points=[[138,50,91],[151,51,96],[143,49,95],[-138,50,91]]
  const settings={veins:93,veinRelief:100,tendon:120}
  const bare=patch(points,settings,[0,1,2]),soft=patch(points,{...settings,cushion:70},[0,1,2])
  const a=bare.sample(),b=soft.sample()
  assert.ok(b.ridges[0]>0&&b.ridges[0]<a.ridges[0])
  assert.ok(soft.attributes.footStyle.array[2]<bare.attributes.footStyle.array[2])
  assert.deepEqual(b.positions.slice(-3),a.positions.slice(-3))
})

test('periungual flush follows adjacent skin and leaves the plate and distant skin unchanged',()=>{
  const points=[[136,25,190],[138,25,190],[136,25,193],[136,26,202]]
  const sample=cuticleWarmth=>patch(points,{cuticleWarmth},[0,1,2,1,2,3],[0]).sample().fields
  const plain=sample(0),pink=sample(50)
  assert.ok(pink[1][0]>plain[1][0]&&pink[2][0]>plain[2][0])
  assert.deepEqual(pink[0],plain[0])
  assert.deepEqual(pink[3],plain[3])
})
