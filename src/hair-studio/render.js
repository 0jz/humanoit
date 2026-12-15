import * as T from 'three'
import {origin,size,cell} from './contact.js'
import {scalpOrigin} from './scalp-field.js'
import {fitHeadwear,headwearGLSL} from './headwear.js'
import {keyVector} from '../studio/rig-light.js'
import {N,stride,children,accentMask,defaultAccent} from './curves.js'

function skipWide(out,k,j){
  return j>9&&j%3&&j!==N-1&&out[k+1]>1.525&&
    out[k]**2+(out[k+1]-scalpOrigin[1])**2+(out[k+2]-scalpOrigin[2])**2>.145**2
}

// Fixed-order authored fibers can share all 48 ribbon vertices. Keep one
// full-precision center and taper per knot, with complete fibers on each row.
const rowSize=40
function sharedRibbon({out,ids,widths,shade},dye,centers){
  const count=ids.length,rows=Math.ceil(count/rowSize)
  const data=new Float32Array(rows*rowSize*N*4)
  const fiber=new Float32Array(count*3),mask=new Uint8Array(count)
  for(let i=0;i<count;i++){
    mask[i]=Math.round(255*dye[ids[i]])
    fiber[i*3]=ids[i];fiber[i*3+1]=shade[i]
    let skip=0
    for(let j=0;j<N;j++){
      const p=i*N+j,k=p*3,a=p*4
      data[a]=out[k];data[a+1]=out[k+1];data[a+2]=out[k+2]
      data[a+3]=Math.max(.001,widths[p]/255)
      if(skipWide(out,k,j))skip|=1<<j
    }
    fiber[i*3+2]=skip
  }
  centers.value=new T.DataTexture(data,rowSize*N,rows,T.RGBAFormat,T.FloatType)
  centers.value.needsUpdate=true
  const geometry=new T.InstancedBufferGeometry()
  geometry.instanceCount=count
  geometry.setAttribute('fiber',new T.InstancedBufferAttribute(fiber,3))
  geometry.setAttribute('accentWeight',new T.InstancedBufferAttribute(mask,1,true))
  const indices=new Uint16Array((N-1)*6)
  for(let j=0;j<N-1;j++){
    const a=2*j
    indices.set([a,a+1,a+2,a+1,a+3,a+2],j*6)
  }
  geometry.setIndex(new T.BufferAttribute(indices,1))
  geometry.boundingBox=new T.Box3().setFromArray(out)
  geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new T.Sphere())
  return geometry
}

// Keep the expanded vertex and index buffers out of the view's closures.
// They can be reproduced from the fitted fibers without settling hair again.
function ribbons(fibers,dye,wispStart){
  const count=fibers.ids.length
  const mask=new Uint8Array(count*N*2)
  const data=new Float32Array(count*N*2*10)
  let a=0
  for(let i=0;i<count;i++){
    mask.fill(Math.round(255*dye[fibers.ids[i]]),i*N*2,(i+1)*N*2)
    // Broader underlying strands cover the scalp between visible locks.
    const radiusScale=fibers.widths?(fibers.inner[i]?1.52:1):fibers.ids[i]>=wispStart ? .15 : 1
    for(let j=0;j<N;j++){
      const k=i*stride+3*j,l=j?k-3:k,r=j<N-1?k+3:k,p=fibers.out
      const width=radiusScale*(fibers.widths?Math.max(.001,fibers.widths[i*N+j]/255):1)
      for(const side of [-1,1]){
        data[a++]=p[k];data[a++]=p[k+1];data[a++]=p[k+2]
        data[a++]=p[r]-p[l];data[a++]=p[r+1]-p[l+1];data[a++]=p[r+2]-p[l+2]
        data[a++]=fibers.ids[i];data[a++]=fibers.times?.[i*N+j]??j;data[a++]=side*width;data[a++]=fibers.shade[i]
      }
    }
  }
  const buf=new T.InterleavedBuffer(data,10)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.InterleavedBufferAttribute(buf,3,0))
  geometry.setAttribute('axis',new T.InterleavedBufferAttribute(buf,3,3))
  geometry.setAttribute('strand',new T.InterleavedBufferAttribute(buf,4,6))
  geometry.setAttribute('accentWeight',new T.BufferAttribute(mask,1,true))
  geometry.setIndex(new T.BufferAttribute(new Uint32Array(count*(N-1)*6),1).setUsage(T.DynamicDrawUsage))
  return geometry
}

// Transparent ribbons don't write depth. A lock can cross another between
// its roots and tips, so order individual spans, never the whole hairstyle.
// Counting sort keeps the same vertex IDs for brushes, motion and contacts.
function ribbonOrder(geometry,{out,ids,inner,times},guideSamples){
  const bins=guideSamples?8192:1,skip=0xffff
  const indices=geometry.index.array
  const keys=new Uint16Array(ids.length*(N-1))
  const cursor=new Uint32Array(2*bins)
  const guideDepth=guideSamples?new Float32Array(guideSamples):null
  return (wide,direction,delta)=>{
    cursor.fill(0)
    const {x,y,z}=direction??{x:0,y:0,z:0}
    // Project each guide displacement once. Trimmed followers interpolate
    // between its samples just like the vertex shader.
    if(guideDepth)for(let j=0,k=0;j<guideDepth.length;j++,k+=4)
      guideDepth[j]=x*delta[k]+y*delta[k+1]+z*delta[k+2]
    const origin=x*scalpOrigin[0]+y*scalpOrigin[1]+z*scalpOrigin[2]
    let n=0
    for(let i=0;i<ids.length;i++){
      const guide=ids[i]*N,layer=inner?.[i]?0:1
      let last=0
      for(let j=0;j<N;j++){
        const p=i*N+j,k=p*3
        // Keep short chords over the skull even at full-body scale.
        // Skipped points don't contribute to the longer chord's midpoint.
        if(wide&&skipWide(out,k,j)){
          keys[n++]=skip
          continue
        }
        let depth=0
        if(guideDepth){
          depth=x*out[k]+y*out[k+1]+z*out[k+2]-origin
          if(times){
            const t=times[p],a=Math.floor(t),d=guideDepth[guide+a]
            depth+=t===a?d:d+(guideDepth[guide+a+1]-d)*(t-a)
          }else depth+=guideDepth[guide+j]
        }
        if(j){
          // Half-millimetre bins around the skull. Draw the spread fill
          // before outer fibers at equal depth, from either side.
          const bin=direction?Math.max(0,Math.min(bins-1,Math.floor(bins/2+.5+(last+depth)*1000))):0
          const key=bin*2+layer
          keys[n++]=key
          cursor[key]++
        }
        last=depth
      }
    }
    let size=0
    for(let i=0;i<cursor.length;i++){
      const count=cursor[i]
      cursor[i]=size
      size+=count*6
    }
    n=0
    for(let i=0;i<ids.length;i++){
      let a=i*N*2
      for(let j=1;j<N;j++){
        const key=keys[n++]
        if(key===skip)continue
        const b=(i*N+j)*2
        let k=cursor[key]
        indices[k++]=a;indices[k++]=a+1;indices[k++]=b
        indices[k++]=a+1;indices[k++]=b+1;indices[k++]=b
        cursor[key]=k
        a=b
      }
    }
    geometry.setDrawRange(0,size)
    geometry.index.needsUpdate=true
  }
}

export function strands(base,styled,s,field,fibers=children(base,styled,s),contact){
  const count=fibers.ids.length,dye=accentMask(s)
  const sortDepth=s.cut==='cascade'||(s.cut==='custom'&&!!contact)
  const shared=!!(base.anchors&&fibers.widths&&!fibers.times&&!sortDepth&&!fibers.inner?.some(Boolean))
  const wispStart=base.wispStart
  const motion=new T.DataTexture(new Float32Array(styled.out.length/3*4),N,styled.out.length/stride,T.RGBAFormat,T.FloatType)
  motion.needsUpdate=true
  let restVersion=motion.version
  function resetMotion(){
    if(restVersion===motion.version)return
    motion.image.data.fill(0)
    motion.needsUpdate=true
    restVersion=motion.version
  }
  const skin=new T.DataTexture(field?.data??new Uint8Array(1),field?.w??1,field?.h??1,T.RedFormat)
  skin.magFilter=skin.minFilter=T.LinearFilter
  skin.wrapS=T.RepeatWrapping
  skin.needsUpdate=true
  const viewport=new T.Vector4()
  const volume=new T.Data3DTexture(contact?.data??new Uint8Array([255]),...(contact?size:[1,1,1]))
  volume.format=T.RedFormat;volume.magFilter=volume.minFilter=T.LinearFilter;volume.needsUpdate=true
  const rows=Math.ceil(count*N/1024)
  const emptySlots=new T.DataTexture(new Uint32Array(1),1,1,T.RedIntegerFormat,T.UnsignedIntType)
  const emptyOffsets=new T.DataTexture(new Uint8Array(4),1,1)
  emptySlots.needsUpdate=emptyOffsets.needsUpdate=true
  let directory
  function useSurface(field){
    volume.image.data=field.data
    volume.needsUpdate=true
  }
  function useContact(data,slots){
    // 0 live drape, 1 dense clip, 2 compact clip, 3 clip with no contacts.
    const mode=!data?0:!slots?1:slots.length?2:3
    const height=(data?.length??0)/4096
    const invalidCompact=mode===2&&(
      !(slots instanceof Uint32Array)||slots.length!==count*N||!Number.isInteger(height)||height<1||height>rows)
    if(invalidCompact||(mode===1&&height!==rows)||(mode===3&&height!==0))
      throw Error('Hair contacts changed during playback. Rebuild Dynamic.')
    const {offsetMode,offsets,slotMap}=uniforms
    offsetMode.value=mode
    if(directory!==slots){
      if(slotMap.value!==emptySlots)slotMap.value.dispose()
      directory=slots
      slotMap.value=emptySlots
      if(mode===2){
        const padded=rows*1024
        const index=slots.buffer.byteLength-slots.byteOffset>=padded*4?
          new Uint32Array(slots.buffer,slots.byteOffset,padded):new Uint32Array(padded)
        if(index.buffer!==slots.buffer)index.set(slots)
        slotMap.value=new T.DataTexture(index,1024,rows,T.RedIntegerFormat,T.UnsignedIntType)
        slotMap.value.needsUpdate=true
      }
    }
    // WebGL2 textures have immutable dimensions. Allocate a fresh object
    // only when changing clips requires a different number of rows.
    if(offsets.value!==emptyOffsets&&offsets.value.image.height!==height){
      offsets.value.dispose()
      offsets.value=emptyOffsets
    }
    if(!height)return
    if(offsets.value===emptyOffsets)offsets.value=new T.DataTexture(data,1024,height)
    else offsets.value.image.data=data
    offsets.value.needsUpdate=true
  }
  const uniforms={useTaper:{value:!!fibers.widths},offsetMode:{value:0},offsets:{value:emptyOffsets},slotMap:{value:emptySlots},bodyField:{value:volume},fieldOrigin:{value:new T.Vector3(...origin)},fieldSize:{value:new T.Vector3(...size)},skinRadius:{value:skin},skinOrigin:{value:new T.Vector3(...scalpOrigin)},viewportHeight:{value:1},motion:{value:motion},tint:{value:new T.Color()},accent:{value:new T.Color()},finish:{value:new T.Vector4()},sun:{value:new T.Vector3()},power:{value:1}}
  uniforms.moving={value:false}
  uniforms.hairCover={value:new T.Vector4()}
  if(shared){
    uniforms.centers={value:null}
    uniforms.wide={value:false}
  }
  // The hair is one batch. Keep depth testing against skin and clothes, but
  // let neighboring fibers contribute fractional coverage to the same pixel.
  const material=new T.ShaderMaterial({side:T.DoubleSide,uniforms,
    defines:{CLOSE_CROP:!!base.closeCrop,SHARED_RIBBON:shared},
    transparent:true,depthWrite:false,forceSinglePass:true,
    vertexShader:`
      attribute float accentWeight;
      #ifdef SHARED_RIBBON
      attribute vec3 fiber;
      uniform highp sampler2D centers;
      uniform bool wide;
      vec4 strand;
      #else
      attribute vec3 axis;
      attribute vec4 strand;
      #endif
      uniform bool moving;
      uniform sampler2D motion,skinRadius,offsets;
      uniform int offsetMode;
      uniform bool useTaper;
      uniform highp usampler2D slotMap;
      uniform highp sampler3D bodyField;
      uniform vec3 skinOrigin,fieldOrigin,fieldSize;
      ${headwearGLSL}
      float gap(vec3 q){return (textureLod(bodyField,q,0.).r*255.-128.)*.0005;}
      vec3 drape(vec3 p){
        #ifdef CLOSE_CROP
        return p;
        #else
        if(p.y>1.53)return p;
        for(int pass=0;pass<3;pass++){
          vec3 q=((p-fieldOrigin)/${cell}+.5)/fieldSize;
          if(any(lessThan(q,vec3(.01)))||any(greaterThan(q,vec3(.99))))break;
          float d=gap(q);
          if(d>=.0059)break;
          vec3 h=1./fieldSize;
          vec3 g=vec3(gap(q+vec3(h.x,0,0))-gap(q-vec3(h.x,0,0)),
                      gap(q+vec3(0,h.y,0))-gap(q-vec3(0,h.y,0)),
                      gap(q+vec3(0,0,h.z))-gap(q-vec3(0,0,h.z)));
          float r=length(g);
          p+=r<1.e-6?vec3(0,.012,0):g/r*min(.025,(.006-d)*min(1.4,.012/r));
        }
        return p;
        #endif
      }
      vec3 outsideSkin(vec3 point,int j){
        vec3 r=point-skinOrigin;
        #ifdef CLOSE_CROP
        // A radial lookup cannot distinguish hair behind the ear from
        // skin on its front, nor resolve the neck opening below the skull.
        if(r.y<.018&&r.z<.043)return point;
        #endif
        float len=length(r);
        if(j==0||len>.2||len<1.e-6||r.y<-.135)return point;
        vec2 uv=vec2(.5+atan(r.x,r.z+.0000001)/6.2831853,.5+atan(r.y,length(r.xz))/3.14159265);
        float clearance=mix(.00055,.0028,smoothstep(0.,4.,float(j)));
        if(useTaper)clearance*=min(1.,abs(strand.z));
        float radius=.2*textureLod(skinRadius,uv,0.).r+clearance;
        return fitToScalp(point,r,len,radius);
      }
      uniform vec4 finish;
      uniform float viewportHeight;
      uniform vec3 tint,accent,sun;
      uniform float power;
      varying vec4 fiberColor;
      varying vec2 hair;
      void main(){
        #ifdef SHARED_RIBBON
        int j=gl_VertexID/2;
        // Collapse omitted knots onto the previous endpoint. Every third
        // knot is retained, so two steps reproduce the wide index stream.
        if(wide){
          int skip=int(fiber.z);
          if((skip & (1<<j))!=0)j--;
          if((skip & (1<<j))!=0)j--;
        }
        int sampleId=gl_InstanceID*24+j;
        ivec2 at=ivec2((gl_InstanceID%${rowSize})*24+j,gl_InstanceID/${rowSize});
        vec4 center=texelFetch(centers,at,0);
        vec3 position=center.xyz;
        vec3 axis=texelFetch(centers,at+ivec2(j==23?0:1,0),0).xyz
                 -texelFetch(centers,at-ivec2(j==0?0:1,0),0).xyz;
        strand=vec4(fiber.x,float(j),(gl_VertexID%2==0?-center.w:center.w),fiber.y);
        #else
        int sampleId=gl_VertexID/2,j=sampleId%24;
        #endif
        vec3 p=position,d=vec3(0.);
        if(moving){
          int i=int(strand.x),k=int(strand.y);
          vec3 a0=texelFetch(motion,ivec2(k,i),0).xyz;
          vec3 a1=texelFetch(motion,ivec2(min(k+1,23),i),0).xyz;
          p+=mix(a0,a1,fract(strand.y));
          d=a1-texelFetch(motion,ivec2(max(k-1,0),i),0).xyz;
        }
        if(offsetMode==1||offsetMode==2){
          int id=sampleId;
          if(offsetMode==2)id=int(texelFetch(slotMap,ivec2(id%1024,id/1024),0).r)-1;
          if(id>=0)p+=(texelFetch(offsets,ivec2(id%1024,id/1024),0).xyz*255.-128.)*.001;
        }else if(offsetMode==0&&j>0)p=drape(p);
        vec4 mv=modelViewMatrix*vec4(outsideSkin(p,j),1.);
        vec3 T=normalize(mat3(modelViewMatrix)*(axis+d)+vec3(1.e-8));
        vec3 V=isOrthographic?vec3(0.,0.,1.):normalize(-mv.xyz);
        float t=float(j)/23.;
        vec3 lateral=normalize(cross(T,V)+vec3(1.e-8));
        float width=finish.x*abs(strand.z)*(1.-.95*smoothstep(.69,1.,t));
        // Project a physical half-width into the active framebuffer, then
        // expand the silhouette by a filter radius on either side.
        float px=.5*viewportHeight*projectionMatrix[1][1]/(isOrthographic?1.:max(.001,-mv.z));
        float radius=width*px;
        float edge=sign(strand.z)*(radius+.72);
        mv.xyz+=lateral*(edge/px);
        vec3 F=normalize(mat3(modelViewMatrix)*vec3(position.x,max(.0,position.y-1.61),position.z-.01)+vec3(1.e-8));
        // Evaluate lighting at guide samples. The expanded ribbons put most
        // of the extra workload on the fragment stage, so keep that stage small.
        hair=vec2(edge,radius);
        gl_Position=projectionMatrix*mv;
        vec3 l=normalize(mat3(viewMatrix)*sun),v=V,n=F;
        float facing=clamp(dot(n,l)*.55+.54,.09,1.);
        float diffuse=sqrt(max(0.,1.-pow(abs(dot(T,l)),2.)));
        float h=dot(T,normalize(l+v));
        float a=exp(-pow(abs(h-.06)*6.,2.));
        float b=exp(-pow(abs(h+.21)*4.,2.));
        float studio=exp(-pow(abs(dot(T,normalize(v+vec3(.32,.58,.3))))*5.,2.));
        float occlusion=mix(1.-finish.z,1.,smoothstep(0.,.18,t));
        vec3 pigment=mix(tint,accent,accentWeight*smoothstep(.14,.44,t));
        vec3 c=pigment*(.63+diffuse*facing*1.25)*(1.+finish.w*t);
        c+=finish.y*facing*(a*vec3(.23,.217,.204)+b*(sqrt(pigment)*.32));
        float facingView=dot(n,v);
        c+=vec3(.021,.023,.03)*pow(1.-abs(facingView),4.)*diffuse;
        c*=mix(1.,.32,smoothstep(.34,.67,t));
        c+=finish.y*studio*vec3(.127,.13,.135)*(.3+.7*max(0.,facingView));
        float visibility=mix(.28,1.,smoothstep(-.42,.28,facingView));
        visibility*=mix(smoothstep(-.08,.2,facingView),1.,smoothstep(.15,.42,t));
        fiberColor=vec4(c*occlusion*strand.w*power*.87,mix(visibility,1.,smoothstep(.53,.84,t)));
      }`,
    fragmentShader:`
      varying vec4 fiberColor;
      varying vec2 hair;
      void main(){
        // Integral of a box filter across the strand. Subpixel hairs keep
        // their optical weight without an alpha cutoff or a stochastic mask.
        float r=hair.y;
        float coverage=clamp(min(2.*r,r+.72-abs(hair.x))/1.44,0.,1.);
        gl_FragColor=vec4(fiberColor.rgb,coverage*fiberColor.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`})
  const geometry=()=>shared?sharedRibbon(fibers,dye,uniforms.centers):ribbons(fibers,dye,wispStart)
  const mesh=new T.Mesh(geometry(),material)
  // Picking uses the fitted centerlines, never the shader-expanded strip.
  if(shared)mesh.raycast=()=>{}
  mesh.name='Hair Studio fibers'
  mesh.frustumCulled=false
  mesh.renderOrder=3
  const direction=sortDepth?new T.Vector3(0,0,1):null
  const centre=new T.Vector3(),axis=new T.Vector3(),orientation=new T.Matrix4()
  let playback=false,wide=false,motionVersion
  const guideSamples=sortDepth?motion.image.data.length/4:0
  const makeOrder=()=>shared?far=>{uniforms.wide.value=far}:ribbonOrder(mesh.geometry,fibers,guideSamples)
  let order=makeOrder()
  function applyOrder(){
    order(wide,direction,motion.image.data)
    motionVersion=motion.version
  }
  applyOrder()
  // The library mannequin borrows these buffers with its own camera and
  // neutral motion. Leave the active viewport's draw range and order intact.
  function withPortraitOrder(camera,still,draw){
    if(!direction&&!wide)return draw()
    try{
      order(false,direction&&camera.getWorldDirection(axis).negate(),still)
      return draw()
    }finally{applyOrder()}
  }
  function suspend(){
    if(!order)return false
    const geometry=mesh.geometry
    // Three needs every attribute still attached when it deletes GL buffers.
    // Also release arrays from any geometry retained by a cached render list.
    geometry.dispose()
    if(shared){
      uniforms.centers.value.dispose()
      uniforms.centers.value=null
    }
    geometry.setIndex(null)
    for(const key in geometry.attributes)geometry.deleteAttribute(key)
    geometry.setDrawRange(0,0)
    order=null
    return true
  }
  function resume(){
    if(order)return false
    mesh.geometry=geometry()
    order=makeOrder()
    applyOrder()
    return true
  }
  mesh.onBeforeRender=(renderer,scene,camera)=>{
    if(!order)return
    uniforms.moving.value=motion.version!==restVersion
    const height=uniforms.viewportHeight.value=renderer.getCurrentViewport(viewport).w
    let far=false
    if(playback){
      centre.fromArray(scalpOrigin).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
      const px=.1*height*camera.projectionMatrix.elements[5]/(camera.isOrthographicCamera?1:Math.max(.01,-centre.z))
      far=px<(wide?285:245)
    }
    if(direction){
      // Camera translation changes every depth by the same amount.
      const m=orientation.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld).elements
      axis.set(m[2],m[6],m[10]).normalize()
      if(far===wide&&motionVersion===motion.version&&direction.distanceToSquared(axis)<1e-16)return
      direction.copy(axis)
    }else if(far===wide)return
    wide=far
    applyOrder()
  }
  const lines=new Float32Array(styled.out.length/stride*(N-1)*6)
  const lineGeom=new T.BufferGeometry()
  lineGeom.setAttribute('position',new T.BufferAttribute(lines,3))
  const lineMat=new T.LineBasicMaterial({color:0x89e0ff})
  const guides=new T.LineSegments(lineGeom,lineMat)
  guides.frustumCulled=false
  function paint(p){
    let offset=0
    for(let i=0;i<p.length;i+=3){
      if((i/3)%N===N-1)continue
      for(let d=0;d<6;d++)lines[offset++]=p[i+d]
    }
    lineGeom.attributes.position.needsUpdate=true
  }
  paint(styled.out)
  let hasDye=dye.some(Boolean)
  function updateAccent(opt){
    if(!hasDye&&!opt.edits?.some(edit=>edit.op==='Tint'))return
    const next=accentMask(opt)
    if(!next.some((v,i)=>v!==dye[i]))return
    dye.set(next)
    hasDye=dye.some(Boolean)
    if(!order)return
    const accent=mesh.geometry.attributes.accentWeight,mask=accent.array
    const copies=shared?1:N*2
    for(let i=0;i<count;i++)mask.fill(Math.round(255*dye[fibers.ids[i]]),i*copies,(i+1)*copies)
    accent.needsUpdate=true
  }
  function update(look,dynamic=false){
    fitHeadwear(uniforms.hairCover.value,look.hairCover)
    playback=dynamic
    if(!playback&&wide){
      wide=false
      if(order)applyOrder()
    }
    const opt=look.groom
    updateAccent(opt)
    keyVector(uniforms.sun.value,look)
    uniforms.power.value=2**(look.exposure||0)*(.45+.55*(look.keyPower??100)/100)
    uniforms.tint.value.set(look.shade==='clay'||look.shade==='rig'?'#aaa8ae':look.hairColor)
    uniforms.accent.value.set(look.shade==='clay'||look.shade==='rig'?'#aaa8ae':opt.accent??defaultAccent)
    uniforms.finish.value.set(.0000021*opt.width,opt.gloss*.01,opt.roots*.01,opt.tips*.025)
  }
  return {fibers,mesh,guides,motion,resetMotion,paint,update,useContact,useSurface,suspend,resume,withPortraitOrder,get suspended(){return !order},dispose(){
    useContact()
    volume.dispose();emptySlots.dispose();emptyOffsets.dispose()
    mesh.removeFromParent();guides.removeFromParent();motion.dispose();skin.dispose();material.dispose();suspend();lineGeom.dispose();lineMat.dispose()
  }}
}
