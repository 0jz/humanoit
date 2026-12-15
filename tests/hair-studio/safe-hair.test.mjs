import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fitSafeHair} from '../../src/hair-studio/safe-hair.js'
import {N,stride,guides} from '../../src/hair-studio/curves.js'
import {scalpOrigin} from '../../src/hair-studio/scalp-field.js'

// Source in mm, with roots on a spherical cap after registration.
function sample(n,t){
  const buffer=new ArrayBuffer(16+n*(4+t*12))
  new Uint32Array(buffer,0,4).set([n,t,0x05219a,0x31464853])
  const ids=new Uint32Array(buffer,16,n),points=new Float32Array(buffer,16+n*4)
  for(let i=0;i<n;i++){
    ids[i]=(i*31+27)%32768
    const y=24+70*(i%113)/112,r=Math.sqrt(10000-y*y)
    const x=r*Math.sin(i*2.4),z=r*Math.cos(i*2.4)
    for(let j=0;j<t;j++){
      const k=(i*t+j)*3,u=j/(t-1)
      points[k]=(x+30*u)/.85
      points[k+1]=(y+35+20*u*u)/.85
      points[k+2]=(z-20+15*Math.sin(u*6))/.85
    }
  }
  return {buffer,ids,points}
}
const radius=()=>100
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} expected ${b}`)

test('SAFE-Hair retains real follicles and guides, skipping a chord through the ear',()=>{
  const {buffer,ids,points}=sample(20001,N)
  // Both endpoints clear the ear, but the segment goes through its centre.
  const crossing=37
  points.set([79/.85,55/.85,-28/.85,79/.85,-31/.85,-28/.85],crossing*stride+36)
  const {data,color,mapping}=fitSafeHair(buffer,radius)
  assert.equal(data.strandOnly,true)
  assert.equal(data.positions,undefined)
  assert.equal(data.indices,undefined)
  assert.equal(color,'#05219a')
  near(mapping.originY,1575)
  near(mapping.scaleY,.85)
  const {src,links,fibers,follicleIds}=data
  assert.equal(src.length,guides*stride)
  assert.equal(fibers.length,20000*stride)
  assert.equal(links.length,20000)
  assert.equal(new Set(links).size,guides)
  assert.deepEqual(follicleIds,ids.filter((_,i)=>i!==crossing))
  const represented=new Set()
  for(let i=0;i<links.length;i++){
    const k=i*stride,g=links[i]*stride
    if(!represented.has(g)&&src.subarray(g,g+stride).every((v,j)=>v===fibers[k+j]))represented.add(g)
    near(Math.hypot(...scalpOrigin.map((v,d)=>fibers[k+d]-v)),.1)
    const tip=(i+(i>=crossing?1:0))*stride+stride-2
    near(fibers[k+stride-2],(mapping.originY+mapping.scaleY*points[tip])*.001)
  }
  assert.equal(represented.size,guides)
})

test('sparse SAFE-Hair results repeat deterministically and preserve the source curve parameter',()=>{
  const t=64,larger=()=>120
  const {buffer,ids,points}=sample(guides,t)
  const padded=new Uint8Array(buffer.byteLength+2)
  padded.set(new Uint8Array(buffer),1)
  const {data,mapping}=fitSafeHair(padded.subarray(1,-1),larger)
  near(mapping.scaleY,1.02)
  near(mapping.originY,1568)
  assert.deepEqual(data,fitSafeHair(buffer,larger).data)
  assert.deepEqual(padded.subarray(1,-1),new Uint8Array(buffer))
  assert.equal(data.follicleIds.length,20000)
  assert.equal(new Set(data.links).size,guides)
  for(let i=0;i<20000;i++){
    const row=Math.floor(i*guides/20000)
    assert.equal(data.follicleIds[i],ids[row])
    if(i&&data.follicleIds[i-1]===ids[row])continue
    for(let j=0;j<N;j++){
      const f=j*(t-1)/(N-1),k=Math.min(t-2,Math.floor(f)),w=f-k
      const a=(row*t+k)*3+2
      near(data.fibers[i*stride+j*3+2],(1.02*(points[a]*(1-w)+points[a+3]*w)+34)*.001)
    }
  }
})

test('invalid SAFE-Hair payloads fail before fitting, including corruption in unsampled knots',()=>{
  const {buffer,ids,points}=sample(guides,64)
  const header=new Uint32Array(buffer,0,4)
  const reject=input=>assert.throws(()=>fitSafeHair(input,()=>assert.fail('unexpected scalp lookup')),/SAFE-Hair/)
  for(const bad of [null,buffer.slice(0,15),buffer.slice(0,-1),new ArrayBuffer(buffer.byteLength+4)])reject(bad)
  for(const [array,i,value] of [[header,0,guides-1],[header,0,32769],[header,1,1],[header,1,65],
    [header,2,0x1000000],[header,3,0],[ids,0,ids[1]],[ids,0,32768],
    [points,4,NaN],[points,points.length-1,Infinity],[points,7,-5001]]){
    const original=array[i]
    array[i]=value
    reject(buffer)
    array[i]=original
  }
  points.fill(0,0,3*64)
  reject(buffer)
})
