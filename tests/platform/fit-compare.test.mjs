import test from 'node:test'
import assert from 'node:assert/strict'
import {comparePixels,validateStudy} from '../../scripts/fit/compare.mjs'

function image(width,height,pixel){
  const data=new Uint8ClampedArray(width*height*4)
  for(let i=0;i<width*height;i++)data.set(pixel(i%width,Math.floor(i/width)),i*4)
  return {data,width,height}
}

test('opposite gradients survive matching averages, with render minus reference sign',()=>{
  const ramp=sign=>image(6,3,(x,y)=>[90+sign*(y-1)*10,70,50+10*x,255])
  const {regions:{finger}}=comparePixels({images:[ramp(1),ramp(-1)],options:{regions:{finger:[1,0,3,3]}}})
  assert.equal(finger.common,9)
  assert.equal(finger.delta.r,0)
  assert.equal(finger.reference.redGreenY,20)
  assert.equal(finger.render.redGreenY,-20)
  assert.equal(finger.delta.redGreenY,-40)
  assert.equal(finger.delta.lumaX,0)
  assert.ok(finger.delta.lumaY<0)
  assert.equal(finger.reference.b,70)
})

test('bright tail uses nearest rank on common pixels, missing bands remain unknown',()=>{
  const a=image(100,1,x=>[0,0,0,x===99?0:255])
  const b=image(100,1,x=>x>95?[255,255,255,255]:[0,0,0,255])
  const {regions:{full}}=comparePixels({images:[a,b]})
  assert.equal(full.common,99)
  assert.equal(full.delta.p98,255)
  assert.equal(full.delta.lumaY,null)
})

test('scan rows distinguish shifted edges, changing negative space and merged toes',()=>{
  const mask=range=>image(10,5,(x,y)=>[0,0,0,y&&range.includes(x)?255:0])
  const compare=b=>comparePixels({images:[mask([1,2,5,6,7]),mask(b)],
    options:{mask:'alpha',rows:[0,2],regions:{toes:[1,1,9,4]}}}).regions.toes
  const shifted=compare([2,3,5,6,7,8,9])
  assert.equal(shifted.iou,4/8)
  assert.equal(shifted.rows.length,1)
  assert.deepEqual(shifted.rows[0].delta,{left:1,right:2,width:1,gaps:[-1]})
  assert.equal(compare([2,3,4]).rows[0].delta.gaps,null)
  const missing=compare([])
  assert.equal(missing.rows[0].delta.left,null)
  assert.equal(missing.delta,null)
  assert.equal(missing.iou,0)
})

test('luma thresholds are complementary and an empty union is not perfect overlap',()=>{
  const a=image(4,3,x=>[127+x,127+x,127+x,255])
  const check=mask=>comparePixels({images:[a,a],options:{mask}}).regions.full
  assert.equal(check('light').common,9)
  assert.equal(check('dark').common,3)
  const empty=comparePixels({images:[a,a],options:{mask:'light',threshold:255}}).regions.full
  assert.equal(empty.iou,null)
})

test('reject mismatched registration sizes and invalid regions or scan requests',()=>{
  const a=image(3,3,()=>[0,0,0,255])
  assert.throws(()=>comparePixels({images:[a,{...a,width:4}]}),/identical/)
  for(const options of [{regions:{bad:[0,1,3,3]}},{rows:[1]},{mask:'alpha',rows:[-1]},{mask:'blue'}])
    assert.throws(()=>comparePixels({images:[a,a],options}))
})

test('batch camera checks require explicit matching keys for a keyed view',()=>{
  const photo={name:'front',reference:'original.png',render:'front.png'}
  const profile={...photo,name:'side',cameraKeys:['side-1','side-1']}
  const study={revision:'a1',views:[photo,profile]}
  assert.doesNotThrow(()=>validateStudy(study))
  for(const cameraKeys of [null,[],['one'],['',''],[' ',' '],['A','B'],[1,1],['a','a','a']])
    assert.throws(()=>validateStudy({...study,views:[photo,{...profile,cameraKeys}]}),/side.*cameraKeys/)
  for(const invalid of [{revision:''},{views:[]},{views:[photo,photo]},{views:[{...photo,reference:''}]}])
    assert.throws(()=>validateStudy({...study,...invalid}))
})
