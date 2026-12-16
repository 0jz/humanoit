import {BufferAttribute,Vector3,Vector4} from 'three'
import {previewIndexBuffer} from '../preview-index.js'

// The four cords are independent closed tubes. Always keep the crossings
// and crests (quarter periods). Between them, bound a shortcut by the worst
// deviation along any of the seven longitudinal edges of the fitted tube.
export function adaptiveCords(mesh,rings,quarter,sides){
  const geo=mesh.geometry,position=geo.attributes.position
  const stride=3*sides,points=position.count/sides
  // Older saved motion layouts must retain their own topology.
  if(position.count>=65535||points!==4*rings||geo.index.count!==position.count*6||
     geo.groups.length!==1)return
  const full=new Uint16Array(geo.index.array)
  const index=new BufferAttribute(full,1)
  geo.setIndex(index)
  const compact=previewIndexBuffer(geo),preview=compact.array
  const errors=new Float32Array(points),split=new Uint8Array(points)
  const center=new Vector3(),viewport=new Vector4()
  let version=-1,lastScale=0,count=0

  // Each possible split has its own unique midpoint. Cache squared errors
  // across camera moves, but recompute them after deformation or a refit.
  function measure(start,end,length){
    const p=position.array,a=start*stride,b=end*stride
    let max=0
    for(let i=1;i<length;i++){
      const t=i/length,c=a+i*stride
      for(let j=0;j<stride;j+=3){
        const x=p[c+j]-p[a+j]-t*(p[b+j]-p[a+j])
        const y=p[c+j+1]-p[a+j+1]-t*(p[b+j+1]-p[a+j+1])
        const z=p[c+j+2]-p[a+j+2]-t*(p[b+j+2]-p[a+j+2])
        max=Math.max(max,x*x+y*y+z*z)
      }
    }
    return max
  }

  let limit,changed
  function span(start,end,length){
    if(length>1){
      const half=length/2,mid=start+half
      if(errors[mid]<0)errors[mid]=measure(start,end,length)
      // Refine at 0.35 pixels. Coarsen only below 0.28 to avoid flicker.
      const next=errors[mid]>limit*(split[mid] ? .64 : 1)?1:0
      if(split[mid]!==next){split[mid]=next;changed=true}
      if(next){
        span(start,mid,half)
        span(mid,end,half)
        return
      }
    }
    const a=start*sides,b=end*sides
    for(let j=0;j<sides;j++){
      const k=(j+1)%sides
      preview[count++]=a+j;preview[count++]=a+k;preview[count++]=b+k
      preview[count++]=a+j;preview[count++]=b+k;preview[count++]=b+j
    }
  }

  function update(scale){
    if(version!==position.version)errors.fill(-1)
    else if(Math.abs(scale-lastScale)<=.005*lastScale)return
    lastScale=scale
    version=position.version
    limit=(.35/scale)**2
    count=0
    changed=false
    for(let i=0;i<points;i+=quarter){
      const end=i+quarter
      span(i,end%rings?end:end-rings,quarter)
    }
    if(changed||!compact.version){
      compact.clearUpdateRanges()
      compact.addUpdateRange(0,count)
      compact.needsUpdate=true
    }
  }

  mesh.onBeforeShadow=()=>geo.setIndex(index)
  mesh.onBeforeRender=(renderer,scene,camera,geometry,material)=>{
    if(!camera.userData.studioViewport||material.wireframe)return geo.setIndex(index)
    const height=renderer.getCurrentViewport(viewport).w
    const world=mesh.matrixWorld.getMaxScaleOnAxis()
    let scale=height*Math.abs(camera.projectionMatrix.elements[5])*.5*world
    if(camera.isPerspectiveCamera){
      // Decoded motion meshes bypass Three's frustum test and update their
      // positions in place. They don't otherwise refresh their bounds.
      if(!geo.boundingSphere||(!mesh.frustumCulled&&version!==position.version))geo.computeBoundingSphere()
      const sphere=geo.boundingSphere
      center.copy(sphere.center).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
      scale/=Math.max(camera.near,-center.z-world*sphere.radius)
    }
    update(scale)
    if(count===full.length)return geo.setIndex(index)
    geo.setIndex(compact)
    geo.setDrawRange(0,count)
  }
  mesh.onAfterRender=()=>{
    geo.setIndex(index)
    geo.setDrawRange(0,Infinity)
  }
}
