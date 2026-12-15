import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {createFigure,isDynamicFrame} from './figure.js'
import {studioSeat} from './seat.js'
import {createFloor} from './floor.js'
import {makeLight} from './rig-light.js'
import {studioLook} from './fabric.js'
import {createWire} from './wire.js'
import {readOptics} from './optics.js'
import {qualityPipeline} from './quality-pipeline.js'

// OrbitControls can move the target without emitting change until it has
// travelled 1 mm. At eye distance that's several pixels in an on-demand view.
class PreviewOrbit extends OrbitControls {
  update(delta){
    const changed=super.update(delta)
    this.previousTarget??=this.target.clone()
    const panned=this.previousTarget.distanceToSquared(this.target)>1e-16
    this.previousTarget.copy(this.target)
    if(panned&&!changed)this.dispatchEvent({type:'change'})
    return changed||panned
  }
}

// The contact shadow takes five passes. Both feet remain planted in the
// standing routines, including the live phase before the bake arrives.
export function updateFloorShadow(floor,geometry,frame,last,now,group){
  if(!floor.floor.visible)return 0
  const playback=frame.blendPreview||isDynamicFrame(frame)
  if(playback&&last&&now-last<100)return last
  floor.refresh(geometry,group,frame.preview)
  return playback?now:0
}

export async function createStage(host,body,{panOnDrag=false}={}){
  const scene=new T.Scene()
  let camera=new T.PerspectiveCamera(20,1,.012,80)
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance',preserveDrawingBuffer:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate=false
  renderer.setClearColor(0x000000,0)
  const quality=qualityPipeline(renderer)
  host.appendChild(renderer.domElement)
  const orbit=new PreviewOrbit(camera,renderer.domElement)
  orbit.minDistance=.11;orbit.maxDistance=15;orbit.maxPolarAngle=Math.PI
  orbit.zoomToCursor=true;orbit.zoomSpeed=.75
  const panSpeed=panOnDrag?1:.76
  orbit.panSpeed=panSpeed;orbit.rotateSpeed=.68
  if(panOnDrag){
    orbit.screenSpacePanning=true
    orbit.mouseButtons.LEFT=T.MOUSE.PAN
    // OrbitControls swaps pan and rotate for Shift/Ctrl/Cmd. Keep those
    // drags panning and preserve Alt orbit when using a hair brush.
    renderer.domElement.addEventListener('pointerdown',e=>{
      if(e.button!==0||e.pointerType==='touch')return
      orbit.mouseButtons.LEFT=e.altKey||e.shiftKey||e.ctrlKey||e.metaKey?T.MOUSE.ROTATE:T.MOUSE.PAN
    },true)
  }
  const light=makeLight(scene),floor=createFloor(renderer,scene,{key:light.key})
  const figure=await createFigure(body),wire=createWire(body,figure.mesh)
  figure.surface.material.addEventListener('bodytexture',()=>render())
  const seat=studioSeat(body)
  scene.add(figure.group,wire.lines,seat.group)
  let state,appearance,ready=false,reference=null,sequence=0
  let baseDistance=5,cameraState
  const screenX=new T.Vector3()
  const onRender=new Set(),onUpdate=new Set()
  function spacing(){
    const first=figure.geometry.boundingBox,other=reference?.figure.geometry.boundingBox
    if(!other)return 0
    const a=(first.max.x-first.min.x)*.5,b=(other.max.x-other.min.x)*.5
    return Math.max(.76,a+b+.17)*.5
  }
  // Use orbit distance for framing in both projections. OrbitControls zooms
  // by changing camera.zoom, so fold the new scale back into the distance.
  function syncProjection(){
    if(!camera.isOrthographicCamera)return
    const distance=orbit.getDistance()/camera.zoom
    if(camera.zoom!==1){
      camera.position.sub(orbit.target).divideScalar(camera.zoom).add(orbit.target)
      camera.zoom=1
    }
    orbit.minZoom=distance/orbit.maxDistance
    orbit.maxZoom=distance/orbit.minDistance
    const half=distance*Math.tan(camera.fov*Math.PI/360)
    camera.top=half;camera.bottom=-half
    camera.right=half*camera.aspect;camera.left=-camera.right
    camera.updateProjectionMatrix()
  }
  function setProjection(ortho){
    if(!!camera.isOrthographicCamera===ortho)return
    const next=ortho?new T.OrthographicCamera(-1,1,1,-1,-10,80):new T.PerspectiveCamera(camera.fov,camera.aspect,.012,80)
    next.fov=camera.fov;next.aspect=camera.aspect
    next.position.copy(camera.position)
    next.quaternion.copy(camera.quaternion)
    camera=orbit.object=next
    setOptics(cameraState)
  }
  function setLens(mm){
    setOptics({focal:mm})
  }
  function setOptics(state){
    cameraState=state
    const c=readOptics(state,camera.aspect||1,body.native?.camera)
    const factor=Math.tan(camera.fov*Math.PI/360)/Math.tan(c.vfov*Math.PI/360)
    camera.fov=c.vfov
    camera.near=camera.isOrthographicCamera?-10:c.near*.01
    // OrbitControls unprojects the far plane for cursor zoom. Keep it finite
    // in double precision while matching infinite depth at GPU float precision.
    camera.far=camera.isOrthographicCamera?1000:c.far?c.far*.01:camera.near*1e9
    orbit.minDistance=Math.min(.11,.025/Math.tan(c.vfov*Math.PI/360))
    orbit.maxDistance=Math.max(15,6/Math.tan(c.vfov*Math.PI/360))
    orbit.zoomSpeed=.75*c.speed;orbit.panSpeed=panSpeed*c.speed;orbit.rotateSpeed=.68*c.speed
    camera.updateProjectionMatrix()
    camera.position.sub(orbit.target).multiplyScalar(factor).add(orbit.target)
    baseDistance*=factor
    orbit.update();render()
  }
  let preview=null,orbitFrame=0,lastFloor=0
  function render({studioOnly=false}={}){
    if(!ready)return
    if(orbitFrame){cancelAnimationFrame(orbitFrame);orbitFrame=0}
    syncProjection()
    camera.updateMatrixWorld()
    if(reference){
      screenX.set(1,0,0).applyQuaternion(camera.quaternion).multiplyScalar(spacing())
      for(const node of [reference.figure.group,reference.floor.floor,reference.wire.lines])node.position.set(screenX.x,node.position.y,screenX.z)
      for(const node of [figure.group,floor.floor,wire.lines])node.position.set(-screenX.x,node.position.y,-screenX.z)
      seat.group.position.x=figure.group.position.x
      renderer.shadowMap.needsUpdate=true
    }
    if(preview&&!studioOnly){quality.cancel();preview()}
    else quality.draw(scene,camera,orbit,appearance,studioOnly)
    for(const fn of onRender)fn()
  }
  function padding(){
    if(host.classList.contains('canvas-host'))return Math.min(.845,Math.max(.72,1-48/host.clientHeight))
    return Math.max(.48,Math.min(host.clientWidth<540?.744:.803,1-112/host.clientHeight))
  }
  function framing(){
    const box=figure.geometry.boundingBox
    if(!box)return
    const other=reference?.figure.geometry.boundingBox
    const maxHeight=Math.max(box.max.y,other?.max.y||0)
    const narrow=host.clientWidth<540
    const pad=padding()
    const width=other?spacing()*4.1:(box.max.x-box.min.x)*1.21
    const d=Math.max(maxHeight/pad,width/camera.aspect)/(2*Math.tan(camera.fov*Math.PI/360))
    return {d,other,box,maxHeight,narrow}
  }
  function frame(){
    const bounds=framing()
    if(!bounds)return
    const {d,other,box,maxHeight,narrow}=bounds
    baseDistance=d
    orbit.target.set(other?0:(box.max.x+box.min.x)*.32,maxHeight*(narrow?.477:.482),0)
    camera.position.set(orbit.target.x,orbit.target.y+d*.048,d)
    orbit.update();render()
  }
  // The observer also reports the initial size after the requested crop.
  // A duplicate notification must not reset a skin close-up to full body.
  let lastWidth,lastHeight
  function resize(){
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h||w===lastWidth&&h===lastHeight)return
    lastWidth=w;lastHeight=h
    renderer.setSize(w,h);camera.aspect=w/h
    if(Number.isFinite(cameraState?.fov))camera.fov=readOptics(cameraState,camera.aspect,body.native?.camera).vfov
    camera.updateProjectionMatrix()
    if(ready){
      const next=framing().d
      // Retain the user's pivot, orientation and zoom when docking a panel.
      if(Math.abs(orbit.getDistance()/baseDistance-1)<.01){
        camera.position.sub(orbit.target).multiplyScalar(next/baseDistance).add(orbit.target)
      }
      baseDistance=next
      orbit.update();render()
    }
  }
  function clearComparison(){
    sequence++
    if(!reference)return
    reference.figure.dispose();reference.floor.destroy();reference.wire.dispose();reference=null
    for(const node of [figure.group,floor.floor,wire.lines])node.position.set(0,node.position.y,0)
    renderer.shadowMap.needsUpdate=true
  }
  async function compare(model,look,caption){
    clearComparison()
    if(!model){frame();return}
    const ticket=sequence
    const other=await createFigure(body)
    if(ticket!==sequence){other.dispose();return}
    other.surface.material.addEventListener('bodytexture',()=>render())
    const shadow=createFloor(renderer,scene)
    const topology=createWire(body,other.mesh)
    other.update(model,{...look,quality:appearance?.quality});shadow.refresh(other.geometry);topology.update(look.shade==='wire')
    shadow.surface.uniforms.deep.value=floor.surface.uniforms.deep.value
    scene.add(other.group,topology.lines)
    reference={figure:other,model,look:{...look},floor:shadow,wire:topology,caption,stature:model.values[body.engine==='epic'?0:'height']}
    frame()
  }
  function previewSurface(frame){
    state={...state,positions:frame.positions,normals:frame.normals,values:frame.values??state.values}
    figure.previewSurface(frame)
    wire.update(appearance.shade==='wire')
    render()
  }
  function update(m,look=studioLook,fit=false,contactOnly=false){
    // Update wearable geometry in the same frame as body edits and motion playback.
    for(const updateLayer of onUpdate)look=updateLayer(m,look)??look
    state=m;appearance=look
    seat.update(m)
    if(contactOnly&&ready&&!fit&&!reference){
      // The pose, camera, styling and ground contact stay fixed while
      // sliding a thigh band. Keep the moving shadow on the wearer live.
      figure.update(m,look,true)
      wire.update(look.shade==='wire')
      renderer.shadowMap.needsUpdate=true
      render()
      return
    }
    quality.apply(look)
    figure.update(m,look)
    wire.update(look.shade==='wire')
    const mood=light.setMood(look.light,look)
    host.parentElement.dataset.tone=mood.deep>.5?'dark':'light'
    host.style.background=mood.bg
    floor.surface.uniforms.deep.value=mood.deep
    if(reference){
      reference.floor.surface.uniforms.deep.value=mood.deep
      const other=reference.look
      reference.figure.surface.quality(appearance.quality)
      if(other.clothing!==look.clothing||other.shade!==look.shade){
        other.clothing=look.clothing
        other.shade=look.shade
        reference.figure.update(reference.model,{...other,quality:appearance.quality})
        reference.wire.update(other.shade==='wire')
      }
    }
    floor.floor.visible=look.floor!==false
    if(reference)reference.floor.floor.visible=floor.floor.visible
    lastFloor=updateFloorShadow(floor,figure.geometry,m,lastFloor,performance.now(),figure.group)
    renderer.shadowMap.needsUpdate=true
    ready=true
    if(fit)frame()
    else render()
  }
  if(figure.studio)figure.studio.render=(shadows=true)=>{
    if(shadows)renderer.shadowMap.needsUpdate=true
    render()
  }
  const observer=new ResizeObserver(resize);observer.observe(host);resize()
  orbit.addEventListener('change',()=>{
    // Camera tools call update() and then render() synchronously. Let that
    // draw (or a playing animation) consume the change. Raw pointer and
    // wheel events share one pending draw even on an otherwise idle stage.
    if(!orbitFrame)orbitFrame=requestAnimationFrame(()=>{orbitFrame=0;render()})
  })
  return {renderer,quality,setPreview(draw){preview=draw},get camera(){return camera},setProjection,setLens,setOptics,padding,orbit,scene,frame,render,update,previewSurface,onRender,onUpdate,light,floor,figure,compare,clearComparison,
    get floors(){return reference?[floor.floor,reference.floor.floor]:[floor.floor]},
    get baseDistance(){return baseDistance},get model(){return state},get look(){return appearance},get reference(){return reference},
    dispose(){seat.dispose();cancelAnimationFrame(orbitFrame);quality.dispose();clearComparison();wire.dispose();observer.disconnect();orbit.dispose();figure.dispose();floor.destroy();light.key.shadow.dispose();renderer.dispose();renderer.domElement.remove()}}
}

export function keepFrame(m){
  // Pose engines deliberately reuse buffers on the next edit.
  const frozen={...m}
  for(const k of Object.keys(m))if(ArrayBuffer.isView(m[k]))frozen[k]=m[k].slice()
  if(m.skin)frozen.skin=Object.fromEntries(Object.entries(m.skin).map(([key,v])=>[key,v.slice()]))
  return frozen
}
