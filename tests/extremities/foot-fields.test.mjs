import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector4} from 'three'
import {updateFootFinish} from '../../src/extremities/foot-skin.js'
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

test('long extensor paths reach the five toe bases without adding veins or changing the other foot',()=>{
  const points=[[135,27,171],[160,26,162],[176,26,150],[191,22,142],[204,18,137]]
  const vertices=points.flatMap(([x,y,z])=>[[x,y,z],[x,y,z+1],[x+1,y,z],[-x,y,z]])
  const faces=points.flatMap((_,i)=>[4*i,4*i+1,4*i+2])
  const settings={muscle:0,bone:0,achilles:0,tendon:100}
  const original=patch(vertices,settings,faces)
  const extended=patch(vertices,{...settings,toeExtensors:100},faces)
  const before=original.sample(),after=extended.sample()
  assert.deepEqual(original.attributes.footVein.array,extended.attributes.footVein.array)
  assert.deepEqual(before.fields,after.fields)
  for(let j=1;j<after.positions.length;j+=12){
    assert.ok(after.positions[j]>before.positions[j]+.0002)
    assert.equal(after.positions[j+9],before.positions[j+9])
  }
})

test('the outer ridge, ankle hollow and local blush have independent controls',()=>{
  const points=[[197,26,102],[197,26,103],[198,26,102],[157,82,45],[157,82,46],[158,82,45],[132,42,131]]
  const faces=[0,1,2,3,4,5]
  const off={tendon:0,bone:0,muscle:0,achilles:0,warmth:0,veins:0}
  const {positions,fields}=patch(points,off,faces).sample()
  const shape=patch(points,{...off,outerSweep:100,ankleHollow:100},faces).sample()
  assert.ok(shape.positions[1]>positions[1]+.001)
  assert.ok(shape.positions[10]<positions[10]-.001)
  assert.deepEqual(shape.fields,fields)
  const tint=patch(points,{...off,medialWarmth:55,outerFlush:-55},faces).sample()
  assert.deepEqual(tint.positions,positions)
  assert.ok(tint.fields[0][0]<-.15&&tint.fields[6][0]>.3)
  assert.ok(Math.abs(tint.fields[3][0])<.001)
})

test('motion lifts the matching extended path and preserves a neighbouring tendon at rest',()=>{
  const points=[[133,37,130],[140,21,174],[199,37,89],[206,21,133],
    [129,42,131],[129,42,132],[130,42,131],[201,21,122],[201,21,123],[202,21,122]]
  const {sample,anchor}=patch(points,{toeExtensors:100,tendonFlex:100},[4,5,6,7,8,9])
  const original=sample().positions
  const curled=anchor.slice()
  curled[5]-=.007
  const moved=sample(curled).positions
  assert.ok(moved[13]>original[13]+.0004)
  assert.equal(moved[22],original[22])
})

test('ankle definition raises the front rim and leaves a recess behind it without tinting the skin',()=>{
  const points=[[159,83,30],[159,83,31],[160,83,30],[163,76,18],[163,76,19],[164,76,18]]
  const faces=[0,1,2,3,4,5]
  const base={bone:0,achilles:0,muscle:0,tendon:0}
  const plain=patch(points,base,faces).sample()
  const lean=patch(points,{...base,ankleRidge:85},faces).sample()
  const padded=patch(points,{...base,ankleRidge:85,cushion:100},faces).sample()
  assert.ok(lean.positions[1]>plain.positions[1]+.001)
  assert.ok(lean.positions[10]<plain.positions[10]-.001)
  assert.ok(padded.positions[1]<lean.positions[1])
  assert.ok(padded.positions[10]>lean.positions[10])
  assert.deepEqual(plain.fields,lean.fields)
})

test('matte and undertone have neutral defaults and do not leak between sides or projects',()=>{
  const uniform=new Vector4()
  const finish=settings=>updateFootFinish(uniform,settings).toArray()
  assert.deepEqual(finish(checkedFootDetail({left:{veins:60}})),[0,0,0,0])
  assert.deepEqual(finish({left:{matte:50,rose:-25},right:{matte:75,rose:25}}),[.5,-.25,.75,.25])
  assert.deepEqual(finish({right:{matte:120,rose:-120}}),[0,0,1,-1])
  assert.deepEqual(finish(),[0,0,0,0])
})

test('tendon lightness follows relief, tissue depth and contact independently of shape and veins',()=>{
  const points=[[129,42,131],[129,42,132],[130,42,131],[110,42,131],[-129,42,131]]
  const measure=(settings,load=0)=>{
    const {sample,attributes}=patch(points,{toeExtensors:100,tendon:100,tendonLight:100,...settings},[0,1,2])
    const {positions}=sample(undefined,load)
    return {positions,tone:points.map((_,i)=>attributes.footRelief.array[i*4+2]),veins:attributes.footVein.array}
  }
  const off=measure({tendonLight:0}),lean=measure({}),padded=measure({cushion:100})
  assert.deepEqual(lean.positions,off.positions)
  assert.deepEqual(lean.veins,off.veins)
  assert.ok(lean.tone[0]>padded.tone[0]&&padded.tone[0]>0)
  assert.ok(lean.tone[3]<.005)
  assert.equal(lean.tone[4],0)
  assert.deepEqual(measure({tendon:0}).tone,off.tone)
  assert.deepEqual(measure({},1).tone,off.tone)
})

test('only an active plate receives skin tone beneath the rim, and removing it clears the field',()=>{
  const {attributes,anchor,layer}=patch([[137,25,190],[-137,25,190]],{nailOcclusion:80,cuticleWarmth:60},[],[0,1])
  const {footField,footRelief,footVein}=attributes
  const positions=anchor.slice()
  layer.update({positions,digits:{left:{toePlates:100}}})
  assert.ok(footField.array[0]>0&&footRelief.array[2]<0)
  assert.deepEqual(positions,anchor)
  assert.ok(!footField.array.slice(4).some(Boolean)&&!footVein.array.some(Boolean))
  layer.update({positions,digits:{toePlates:100,left:{toePlates:0}}})
  assert.ok(!footField.array.some(Boolean)&&!footRelief.array.some(Boolean))
  layer.update({positions,digits:{toePlates:100}})
  layer.dispose()
  assert.ok(!footField.array.some(Boolean)&&!footRelief.array.some(Boolean))
})
