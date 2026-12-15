import * as T from 'three'
import {createPoser} from '../posing/index.js'
import {createExtremities} from '../extremities/index.js'
import {applyFeet} from '../extremities/foot-presets.js'
import {createFootDetail} from '../extremities/foot-detail.js'
import {createToeRefinement} from '../extremities/toe-refinement.js'
import {contactSurface} from '../studio/contact-surface.js'
import {syncToePlates,disposeToePlates} from '../extremities/toe-plates.js'
import {createSurface,studioLook} from '../studio/fabric.js'
import {makeLight} from '../studio/rig-light.js'

const width=224,height=168
const cache=new Map()
const idle=fn=>window.requestIdleCallback?window.requestIdleCallback(fn,{timeout:750}):requestAnimationFrame(fn)

// Frame the posed forefoot on a consistent diagonal. Select the reference
// region before deformation so longer or curled tips still affect the crop.
export function footThumbnailCamera(anchor,positions,side){
  const direction=side==='left'?1:-1
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,1)
  camera.position.set(direction*.18,1.24,.72).setLength(.5)
  camera.lookAt(0,0,0)
  camera.rotateZ(-direction*.96)
  camera.updateMatrixWorld()
  const box=new T.Box3(),v=new T.Vector3()
  for(let k=0;k<anchor.length;k+=3){
    if(anchor[k]*direction<0||anchor[k+1]>.075||anchor[k+2]<.070)continue
    box.expandByPoint(v.fromArray(positions,k).applyMatrix4(camera.matrixWorldInverse))
  }
  const size=box.getSize(v)
  const half=Math.max(size.y,size.x*height/width)*.55
  const center=box.getCenter(v)
  center.z=0
  camera.position.add(center.applyQuaternion(camera.quaternion))
  camera.right=half*width/height;camera.left=-camera.right
  camera.top=half;camera.bottom=-half
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return camera
}

// A private solver instance uses the installed rig's neutral bind. The main
// editor reuses its pose, skinning and measurement arrays while dragging.
async function makeStudio(body){
  const neutral={positions:body.anchor,joints:Float32Array.from(body.jointBase,v=>v*.01),rotations:body.jointRotation}
  const pose=createPoser(body),feet=createExtremities(body)
  const surface=await createSurface(body)
  surface.material.defines.STUDIO_PREVIEW=1
  const geometry=new T.BufferGeometry()
  geometry.setIndex(new T.BufferAttribute(body.triangles,1))
  for(const [key,attr] of Object.entries(surface.attributes))geometry.setAttribute(key,attr)
  const mesh=new T.Mesh(geometry,surface.material)
  const tips=createToeRefinement(body),contact=contactSurface()
  let normals
  mesh.castShadow=mesh.receiveShadow=true
  const scene=new T.Scene(),light=makeLight(scene)
  scene.add(mesh)
  light.key.shadow.mapSize.set(512,512)
  Object.assign(light.key.shadow.camera,{left:-.17,right:.17,bottom:-.17,top:.17})
  light.key.shadow.camera.updateProjectionMatrix()
  light.key.shadow.normalBias=.00032
  const target=new T.WebGLRenderTarget(width,height,{colorSpace:T.SRGBColorSpace,samples:4})
  const pixels=new Uint8Array(width*height*4)

  function capture(renderer,camera){
    const prev=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
    const {needsUpdate,enabled}=renderer.shadowMap
    try{
      renderer.setRenderTarget(target)
      renderer.shadowMap.enabled=renderer.shadowMap.needsUpdate=true
      renderer.clear()
      renderer.render(scene,camera)
      renderer.readRenderTargetPixels(target,0,0,width,height,pixels)
    }finally{
      Object.assign(renderer.shadowMap,{enabled,needsUpdate})
      renderer.setRenderTarget(prev,face,level)
    }
    const image=new ImageData(width,height),row=4*width
    for(let j=0;j<height;j++)image.data.set(pixels.subarray(j*row,(j+1)*row),(height-1-j)*row)
    return image
  }
  function draw(renderer,identity,side){
    const {digits,look}=applyFeet({digits:{left:{},right:{}},look:{...studioLook}},identity,side)
    const rest=feet.sculpt(neutral,digits)
    const posed=pose(rest,'a',{clearance:false,angles:feet.angles(digits,null,'a')})
    const m=feet.finish(posed,digits,{rest})
    const detail=look.footDetail&&createFootDetail({body,mesh,rest:rest.positions,settings:look.footDetail})
    try{
      detail?.update({positions:m.positions,digits,time:0,pressure:m.footPressure})
      if(!geometry.attributes.position)geometry.setAttribute('position',new T.BufferAttribute(m.positions,3))
      geometry.attributes.position.array=m.positions
      geometry.attributes.position.needsUpdate=true
      if(normals)geometry.attributes.normal.array=normals
      geometry.computeVertexNormals()
      normals=geometry.attributes.normal.array
      surface.update(look)
      const plates=syncToePlates({body,mesh,m:{...m,digits,restPositions:rest.positions},look,geometry})
      // Tip smoothing is independent of the optional raised plate.
      const patch=tips.update({...m,normals},look,plates)
      if(patch?.seated){
        geometry.attributes.position.array=patch.seated.positions
        geometry.attributes.normal.array=patch.seated.normals
      }
      geometry.computeBoundingBox()
      geometry.computeBoundingSphere()
      mesh.geometry=contact.update(geometry,patch)
      const direction=side==='left'?1:-1
      light.key.target.position.set(direction*.13,0,.12)
      light.setMood('nocturne',{lightAngle:direction*99+37,keyPower:148,fillPower:49,edgePower:33,ambientPower:43,keyElevation:24,exposure:-.26})
      return capture(renderer,footThumbnailCamera(body.anchor,m.positions,side))
    }finally{
      detail?.dispose()
      mesh.geometry=geometry
      disposeToePlates(mesh)
    }
  }
  function dispose(){
    geometry.dispose()
    surface.material.dispose()
    light.key.shadow.dispose()
    tips.dispose();contact.dispose()
    target.dispose()
  }
  return {body,draw,dispose}
}

// Keep the studio only while visible cards are being filled. Neither the
// library database nor the project stores a copy of the rendered pixels.
let studio,release,running
const visible=new Map()
function schedule(){
  if(running)return
  running=true
  idle(async()=>{
    const first=visible.entries().next().value
    if(!first){running=false;return}
    const [canvas,{ctx,identity,side,key,observer}]=first
    observer.disconnect()
    visible.delete(canvas)
    clearTimeout(release)
    try{
      const {body,stage}=ctx
      if(!canvas.isConnected)return
      if(!body?.anchor||!stage?.renderer)throw Error('Foot preview requires an active character.')
      if(!cache.has(key)){
        if(studio?.body!==body){
          studio?.dispose()
          studio=null
          studio=await makeStudio(body)
        }
        if(!canvas.isConnected||stage!==ctx.stage||body!==ctx.body)return
        cache.set(key,studio.draw(stage.renderer,identity,side))
        if(cache.size>32)cache.delete(cache.keys().next().value)
      }
      canvas.getContext('2d').putImageData(cache.get(key),0,0)
    }catch(error){
      canvas.replaceWith(Object.assign(document.createElement('span'),{textContent:'Preview unavailable',title:error.message}))
    }finally{
      running=false
      if(visible.size)schedule()
      release=setTimeout(()=>{studio?.dispose();studio=null},3000)
    }
  })
}

export function footThumbnail(ctx,item){
  const canvas=Object.assign(document.createElement('canvas'),{width,height})
  canvas.setAttribute('aria-hidden','true')
  const side=ctx.side==='left'?'left':'right',identity=item.identity
  const key=JSON.stringify([side,identity[side]])
  if(cache.has(key))canvas.getContext('2d').putImageData(cache.get(key),0,0)
  else{
    const observer=new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting){
        visible.delete(canvas)
        if(!canvas.isConnected)observer.disconnect()
        return
      }
      visible.set(canvas,{ctx,identity,side,key,observer})
      schedule()
    })
    observer.observe(canvas)
  }
  return canvas
}
