import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,Float32BufferAttribute,ShaderLib} from 'three'
import {createSurface} from '../../src/studio/fabric.js'
import {expandAttribute} from '../../src/studio/bake.js'
import {contactSurface} from '../../src/studio/contact-surface.js'

test('foot style reaches the live shader, UV duplicates and contact subdivision',async t=>{
  // A synthetic triangle with one seam and a subdivided edge.
  const body={engine:'momentum',anchor:Float32Array.of(0,0,0,1,0,0,0,1,0),
    regions:{arms:new Float32Array(3),shirt:new Float32Array(3)}}
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.endsWith('height.r8'))return new Response(null,{status:404})
    return new Response(new Uint8Array(url.endsWith('micro-normal.bin')?1024*1024*4:6))
  })
  const surface=await createSurface(body)
  const patch=contactSurface(),mesh=new BufferGeometry()
  t.after(()=>{patch.dispose();mesh.dispose();surface.material.dispose()})
  const style=surface.attributes.footStyle
  assert.equal(style.itemSize,4)
  assert.equal(style.count,3)
  assert.ok(style.array.every(v=>v===0))
  const shader={uniforms:{},vertexShader:ShaderLib.standard.vertexShader,fragmentShader:ShaderLib.standard.fragmentShader}
  surface.material.onBeforeCompile(shader)
  assert.match(shader.vertexShader,/vFootStyle\s*=\s*footStyle\s*;/)
  assert.match(shader.fragmentShader,/varying vec4 [^;]*\bvFootStyle\b/)
  // The UV baker uses the same vertex attributes and assignment block.
  assert.ok(shader.vertexShader.includes(surface.attrs))
  assert.ok(shader.vertexShader.includes(surface.assign))
  assert.ok(Object.keys(surface.attributes).length+3<=16,'reserve position, normal and UV')
  style.setXYZW(0,.5,1,.5,1)
  style.setXYZW(1,1,1,1,0)
  const uv=expandAttribute(style,[1,0,2,1])
  assert.deepEqual(uv.array.slice(0,4),uv.array.slice(-4))
  assert.deepEqual(uv.array.slice(4,8),style.array.slice(0,4))
  mesh.setAttribute('position',new Float32BufferAttribute(body.anchor,3))
  mesh.setAttribute('footStyle',style)
  mesh.computeBoundingBox()
  mesh.computeBoundingSphere()
  const split={base:3,parents:[0,1],index:[0,3,2,3,1,2],positions:new Float32Array(12)}
  const refined=()=>patch.update(mesh,split).attributes.footStyle.array.slice(12,16)
  assert.deepEqual([...refined()],[.75,1,.75,.5])
  style.setXYZW(0,0,0,1,1)
  style.needsUpdate=true
  assert.deepEqual([...refined()],[.5,.5,1,.5])
})
