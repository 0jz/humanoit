import * as T from 'three'
import {vertexShader,glareShader,compositeShader,resolveShader} from './quality-glsl.js'
import {currentQuality,renderDimensions} from './quality.js'

const sceneSamples=[[0,0],[.375,.125],[-.125,.375],[-.375,-.125],[.125,-.375]]
const shader=(fragmentShader,bindings)=>{
  const uniforms=Object.fromEntries(Object.entries(bindings).map(([k,value])=>[k,{value}]))
  return new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,depthTest:false,depthWrite:false,
    blending:T.NoBlending,transparent:false,toneMapped:false})
}
export function qualityPipeline(renderer){
  const float=renderer.extensions.has('EXT_color_buffer_float')
  const type=float?T.HalfFloatType:T.UnsignedByteType
  function target(depth=false){
    const depthTexture=depth?new T.DepthTexture(1,1,T.UnsignedIntType):null
    return new T.WebGLRenderTarget(1,1,{type,depthBuffer:depth,depthTexture})
  }
  const frame=target(true),temp=target(),light=target(),buffer=[target(),target()]
  const view=new T.Camera(),geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  const filter=shader(glareShader,{source:null,stepUV:new T.Vector2(),exposure:1,isolate:true})
  const resolve=shader(resolveShader,{incoming:frame.texture,history:null,weight:1})
  const composite=shader(compositeShader,{
    image:null,viewDepth:frame.depthTexture,glare:null,texel:new T.Vector2(),
    lens:new T.Vector4(),grade:new T.Vector4(),fx:new T.Vector4(),projection:new T.Vector4(),
    perspective:true,indirectLight:true,smoothEdges:true,blur:0,blurLimit:0,blueFix:0,motion:new T.Matrix4()
  })
  const quad=new T.Mesh(geometry,composite)
  quad.frustumCulled=false
  const previous=new T.Matrix4(),now=new T.Matrix4(),inverse=new T.Matrix4(),original=new T.Matrix4()
  const u=composite.uniforms
  let delayed=0,request=0,valid=false,refinements=0,live=false,active=false
  const stats={width:0,height:0,samples:0,hdr:float,processing:false}
  function pass(material,to){
    quad.material=material
    renderer.setRenderTarget(to)
    renderer.render(quad,view)
  }
  function cancel(){
    clearTimeout(delayed);cancelAnimationFrame(request);delayed=request=0
  }
  function clear(){
    cancel()
    if(active)for(const rt of [frame,temp,light,...buffer])rt.setSize(1,1)
    active=false;valid=false
  }
  function apply(appearance){
    const profile=currentQuality(appearance?.quality)
    const shadows=profile?.flags.bDynamicShadows!==false
    if(renderer.shadowMap.enabled!==shadows){
      renderer.shadowMap.enabled=shadows
      renderer.shadowMap.needsUpdate=true
    }
    if(live!==!!profile){valid=false;live=!!profile}
    if(!profile&&active)clear()
  }
  function draw(scene,camera,orbit,look,still=false){
    cancel()
    const profile=currentQuality(look?.quality)
    const output=renderer.getRenderTarget()
    const canvas=renderer.domElement
    if(!profile||output){
      stats.width=canvas.width;stats.height=canvas.height;stats.samples=1;stats.processing=false
      renderer.render(scene,camera);return
    }
    active=true
    const {flags:f,post:p,optics:o}=profile
    const [w,h]=renderDimensions(canvas.width,canvas.height,profile,renderer.capabilities.maxTextureSize,still)
    const canAccumulate=f.bTemporalAA&&!still&&w*h<=6000000
    if(frame.width!==w||frame.height!==h)valid=false
    frame.setSize(w,h)
    // Three replaces an attached DepthTexture on a render target resize.
    // Always take the texture from the current target, never a cached copy.
    u.viewDepth.value=frame.depthTexture
    u.texel.value.set(1/w,1/h)
    now.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    inverse.copy(now).invert()
    if(valid)u.motion.value.multiplyMatrices(previous,inverse)
    else u.motion.value.identity()
    previous.copy(now)
    const proj=camera.projectionMatrix.elements
    const perspective=!!camera.isPerspectiveCamera
    u.projection.value.set(proj[0],proj[5],proj[10],proj[14])
    u.perspective.value=perspective
    u.indirectLight.value=f.bGlobalIllumination
    const focus=o.focus>0?o.focus*.01:orbit.getDistance()
    const focal=.5*proj[0]*.02489
    const circle=f.bDepthOfField&&perspective&&o.fstop>0?focal*focal*w/(.04978*o.fstop*Math.max(.001,focus-focal)):0
    u.lens.value.set(focus,circle,0,0)
    const tone=f.bTonemapper
    // Manual exposure uses a 1/60 s, ISO 100 camera when the physical lens
    // option is on. A zero f-stop means a pinhole (no optical blur).
    const scale=p.AutoExposureApplyPhysicalCameraExposure?1/(60*(o.fstop||2.8)**2):1
    const exposure=2**p.AutoExposureBias*scale
    u.grade.value.set(exposure,p.VignetteIntensity,tone?p.ExpandGamut:0,tone?p.ToneCurveAmount:0)
    u.blueFix.value=tone?p.BlueCorrection:0
    u.fx.value.set(p.BloomIntensity,p.LensFlareIntensity,0,0)
    u.blur.value=valid&&!still?p.MotionBlurAmount:0
    u.blurLimit.value=p.MotionBlurMax*.01
    valid=!still
    const glare=p.BloomIntensity+p.LensFlareIntensity>0
    if(glare){
      const tw=Math.max(1,w>>2),th=Math.max(1,h>>2)
      light.setSize(tw,th);temp.setSize(tw,th)
    }else{light.setSize(1,1);temp.setSize(1,1)}
    if(canAccumulate)for(const target of buffer)target.setSize(w,h)
    else for(const target of buffer)target.setSize(1,1)
    stats.width=w;stats.height=h;stats.processing=true
    refinements=0
    function sample(){
      const j=refinements
      const [x,y]=sceneSamples[j]
      const previousTarget=renderer.getRenderTarget()
      original.copy(camera.projectionMatrix)
      try{
        if(j){
          const values=camera.projectionMatrix.elements
          values[perspective?8:12]+=x*2/w
          values[perspective?9:13]+=y*2/h
          camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
        }
        renderer.setRenderTarget(frame)
        renderer.render(scene,camera)
        let src=frame.texture
        if(canAccumulate){
          resolve.uniforms.history.value=buffer[1-(j&1)].texture
          resolve.uniforms.weight.value=1/(j+1)
          pass(resolve,buffer[j&1])
          src=buffer[j&1].texture
        }
        u.image.value=src
        if(glare){
          const g=filter.uniforms
          g.exposure.value=exposure;g.source.value=src;g.isolate.value=true
          g.stepUV.value.set(1/temp.width,0)
          pass(filter,temp)
          g.source.value=temp.texture;g.isolate.value=false
          g.stepUV.value.set(0,1/light.height)
          pass(filter,light)
          u.glare.value=light.texture
        }else u.glare.value=null
        if(j)u.blur.value=0
        u.smoothEdges.value=f.bTemporalAA&&j===0
        pass(composite,previousTarget)
        stats.samples=++refinements
      }finally{
        if(j){
          camera.projectionMatrix.copy(original)
          camera.projectionMatrixInverse.copy(original).invert()
        }
        renderer.setRenderTarget(previousTarget)
      }
    }
    function step(){
      sample()
      if(refinements<sceneSamples.length)request=requestAnimationFrame(step)
    }
    sample()
    // Restart on motion. Never accumulate a stale silhouette across a rig
    // edit or camera cut. The first frame is always referenceable on its own.
    if(canAccumulate)delayed=setTimeout(()=>{request=requestAnimationFrame(step)},155)
  }
  function dispose(){
    cancel()
    for(const t of [frame,light,temp,...buffer,geometry,filter,resolve,composite])t.dispose()
  }
  return {draw,apply,stats,dispose,cancel}
}
