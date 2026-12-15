import * as T from 'three'
import {bedResponse,enamelMaps} from './toe-enamel.js'
import {enamelLight} from './enamel-light.js'
import {bedTriangles,bedHeight,fitBedRim} from './nail-bed.js'
import {beds} from './nails.js'
import {controlsFor,toes} from './controls.js'
import {smooth} from '../math/mesh.js'

const fitted=new WeakMap(),attachments=new WeakMap()
const V=T.Vector3
const sat=x=>Math.min(1,Math.max(0,x))
const sides=['left','right']

// Fit a smooth second-order surface to each canonical nail bed. We store only
// the projection weights, so a new body shape uses its own metric curvature.
// The distal overhang is excluded because those vertices turn sharply plantar.
function coefficients(samples){
  const n=6
  const a=Array.from({length:n},(_,i)=>[
    ...Array.from({length:n},(_,j)=>samples.reduce((s,p)=>s+p.b[i]*p.b[j],0)),
    ...samples.map(p=>p.b[i])
  ])
  for(let i=0;i<n;i++){
    const scale=a[i][i]
    if(scale<1e-8)throw Error('Insufficient nail bed samples')
    for(let j=i;j<a[i].length;j++)a[i][j]/=scale
    for(let k=0;k<n;k++)if(k!==i){
      const factor=a[k][i]
      for(let j=i;j<a[k].length;j++)a[k][j]-=a[i][j]*factor
    }
  }
  return a.map(row=>row.slice(n))
}
function registration(body){
  if(fitted.has(body))return fitted.get(body)
  const {anchor,jointNames,offsets,jointIds,jointBase,jointRotation,nailMask}=body
  const maps=[]
  for(const side of sides)for(const id of toes){
    const sign=side==='left'?1:-1
    const name=id+'_02',joint=jointNames.indexOf(name+(sign===1?'_l':'_r'))
    const center=new V().fromArray(jointBase,3*joint).multiplyScalar(.01)
    const inv=new T.Quaternion().fromArray(jointRotation,joint*4).conjugate()
    const [lo,hi,x,r]=beds[name],samples=[],mask=[],pad=[]
    const p=new V()
    for(let i=0;i<nailMask.length;i++){
      if(jointIds[offsets[i]]!==joint)continue
      if(!nailMask[i]){pad.push(i);continue}
      mask.push(i)
      p.fromArray(anchor,i*3).sub(center).applyQuaternion(inv).multiplyScalar(1000*sign)
      const u=sign*(p.z-x)/r,v=2*(p.x-lo)/(hi-lo)-1
      if(v<-.87||v>.54||Math.abs(u)>.90||nailMask[i]<.35)continue
      samples.push({k:i*3,b:[1,u,v,u*u,u*v,v*v]})
    }
    maps.push({id,side,sign,mask,pad,indices:samples.map(p=>p.k),weights:coefficients(samples)})
  }
  bedTriangles(body,maps)
  fitted.set(body,maps)
  return maps
}
function measure(map,positions,out){
  for(let i=0;i<out.length;i++){
    const w=map.weights[i],v=out[i].set(0,0,0)
    for(let j=0;j<w.length;j++){
      const k=map.indices[j]
      v.x+=w[j]*positions[k]
      v.y+=w[j]*positions[k+1]
      v.z+=w[j]*positions[k+2]
    }
  }
  return out
}
function frame([o,x,y],matrix){
  x.normalize()
  y.addScaledVector(x,-x.dot(y)).normalize()
  return matrix.makeBasis(x,y,new V().crossVectors(x,y)).setPosition(o)
}
// Match the linear-light complexion adjustment in foot-skin.js. The plate
// sits outside the skin shader, and applied polish carries its own color.
function footTone(color,detail){
  const saturation=(detail?.saturation??0)*.0063
  const light=2**((detail?.lightness??0)*.01)
  const grey=.2126*color.r+.7152*color.g+.0722*color.b
  const channel=x=>Math.max(0,x+(x-grey)*saturation)*light
  return color.setRGB(channel(color.r),channel(color.g),channel(color.b))
}
function plateShape(map,rest,c){
  const {id,sign}=map,big=id==='bigtoe'
  const q=k=>c[id+'Nail'+k]??0
  const fit=measure(map,rest,Array.from({length:6},()=>new V()))
  const [,across,axial]=fit
  const x=across.clone().normalize(),y=axial.clone().addScaledVector(x,-axial.dot(x)).normalize()
  const z=new V().crossVectors(x,y),width=across.length(),half=axial.dot(y)
  const xx=fit[3].dot(z),xy=fit[4].dot(z),yy=fit[5].dot(z)
  const extension=q('Edge'),edge=(extension+(big?.95:.60))*.001
  const thick=(q('Thickness')+(big?.56:.40))*.001
  const tilt=sign*q('Tilt')*Math.PI/180
  const arch=q('Arch')*.01,curve=q('Curve')*.01
  const rounding=q('Corners')*.003
  const fold=1+(c.toePlateFold??0)*.01
  const vertex=[],tri=[],colors=[],weights=[],blend=[],uv=[]
  const phase=toes.indexOf(id)+Number(sign<0)*5
  function add(a,b,h,shade=1,edgeMix=0,skin=0,moon=0,softness=0){
    vertex.push(a,b,h)
    // Preserve physical texel size while the bed width, tilt and aspect vary.
    uv.push(a/.024+.5+phase*.381966,b/.024+.5+phase*.271828)
    weights.push(shade,edgeMix,skin,moon)
    blend.push(softness)
    colors.push(0,0,0)
  }
  const N=40
  const profile=[]
  for(let i=0;i<N;i++){
    const angle=i*Math.PI*2/N
    const dx=Math.cos(angle),dy=Math.sin(angle)
    const power=Math.min(.95,Math.max(.27,(dy<0?.65:.46)+rounding))
    const u=Math.sign(dx)*Math.abs(dx)**power,v=Math.sign(dy)*Math.abs(dy)**power
    // Fit a gently asymmetric cuticle and soften the two distal
    // corners independently. The sign follows the toe, not the camera.
    const side=u*sign,root=smooth(.06,.85,-v)
    const skew=.046*side*(big?1:-.64)
    profile.push([u*(1-.044*root),v*(1+skew*root-.042*side*side*smooth(0,.86,v))])
  }
  // The side wall extends into the toe proximally, closing the slight
  // cavity under the plate. Only the distal rim carries a light free edge.
  const plateRows=[],foldRows=[]
  let liftAtRim
  function ring(r,drop,shade,part,join=true){
    const start=vertex.length/3
    if(part==='fold')foldRows.push(start)
    else if(r>=.56&&drop<1)plateRows.push(start)
    for(const [sx,sy] of profile){
      const distal=sat((sy-.22)*2.2)
      const fade=1-sat((sy-.02)*2.6)
      // Keep the living rim about the same physical width on a small
      // plate. A quartic falloff blends it into the lateral wall.
      const radius=part==='fold'?1+(r-1)*fade*Math.min(1.48,.008/width):r
      const u=radius*sx*.85,t=radius*sy
      const a=u*width,b=half*(t*.79-.005-.23*distal*u*u)+edge*sat(t)
      const X=a*Math.cos(tilt)-b*Math.sin(tilt)
      const Y=a*Math.sin(tilt)+b*Math.cos(tilt)
      const U=X/width,W=Y/half
      const crown=xx*U*U+xy*U*W+yy*W*W
      const lift=width*.15*arch*(1-u*u)+half*.085*curve*(1-t*t)
      const depth=thick*(.82+.18*radius)+.00008
      // Seat the anterior end against the pad as the fitted surface
      // turns down, retaining a distinct lip for intentionally long nails.
      const seat=smooth(.49,1,t)*Math.min(.00021,.48*thick)*(1-smooth(.1,1,extension))
      // The recessed bed bends down at the root. A rounded living
      // fold rises just outside it and is anchored below the surface.
      const recess=smooth(.54,.99,radius)*(.00013+.00010*smooth(0,.9,-t))*fade
      const H=crown+depth+lift-.00009*radius**4-seat-recess*Math.min(fold,1)
      if(part==='fold'){
        const crest=drop>0?Math.min(1,drop/.3):0
        const raise=.001*drop*Math.min(1.45,fold)*fade
        add(X,Y,H+raise-.00010,shade,-1,0,0,.38+.31*(1-crest))
      }else{
        // The pink bed ends across the distal part of the plate. A radial
        // mask here would draw a white outline around both side walls.
        const border=t+.16*u*u+.038*u*sign+.054*extension
        const free=smooth(.73,.98,border)*(.65+.35*smooth(-.42,.70,extension))
        const root=smooth(.48,1,-t)
        const wall=smooth(.40,.86,Math.abs(u))
        const skin=Math.max(.87*wall,.95*root)*(1-free)
        // A faint, off-centre crescent follows the cuticle. The warm bed
        // shows most strongly just before the plate clears the toe.
        const base=smooth(.20,.48,-t-.72*u*u+.10*u*sign)*(1-root)
        const flush=smooth(.21,.66,t)*(1-free)
        const moon=(big?.70:.28)*base-.31*flush
        // A clipped edge sits nearly flush with its bed. Round the
        // normal into that surface as the exposed length approaches zero.
        const lip=.54*(1-smooth(.1,1.6,extension))
        const soft=smooth(.88,1,r)*(.74*(1-free)+lip*free)
        add(X,Y,H-drop*thick*(1+1.45*(1-distal)),shade,free,skin,moon,soft)
      }
    }
    if(part==='shoulder'){
      liftAtRim=fitBedRim(vertex,N,start,bedHeight(map.faces,rest,fit[0],x,y,z))
      if(liftAtRim){
        for(let k=1;k<start;k++){
          const a=vertex[3*k]/width,b=vertex[3*k+1]/half
          const radial=Math.pow((a/.85)**4+(b/.79)**4,.25)
          vertex[3*k+2]+=liftAtRim[(k-1)%N]*smooth(.36,.96,radial)
        }
      }
    }
    if(liftAtRim)for(let k=0;k<N;k++){
      const fade=part==='fold'?smooth(1.19,1.03,r):smooth(.58,.95,r)
      vertex[3*(start+k)+2]+=liftAtRim[k]*fade
    }
    if(!join)return
    for(let i=0;i<N;i++){
      const j=(i+1)%N,a=start+i,b=start+j
      if(part!=='fold'||profile[i][1]<.41)tri.push(a-N,a,b)
      if(part!=='fold'||profile[j][1]<.41)tri.push(b,b-N,a-N)
    }
  }
  add(0,0,thick*.82+.00008+width*.15*arch+half*.085*curve)
  ring(.2,0,1,'top',false)
  for(let i=0;i<N;i++)tri.push(0,1+i,1+(i+1)%N)
  for(const radius of [.39,.56,.72,.84,.91])ring(radius,0,1,'top')
  ring(.96,0,1,'shoulder')
  ring(.99,.085,.99,'top')
  ring(1,.36,.96,'top')
  ring(.997,.90,.94,'top')
  ring(.975,1.10,.89,'top')
  ring(.56,1.10,.83,'top')
  const back=vertex.length/3
  add(0,0,-thick)
  for(let i=0;i<N;i++)tri.push(back,back-N+(i+1)%N,back-N+i)
  const split=tri.length
  if(fold>0){
    ring(.968,-.45,.80,'fold',false)
    ring(.991,.025,.83,'fold')
    ring(1.012,.17,.91,'fold')
    ring(1.046,.29,1,'fold')
    ring(1.09,.24,1,'fold')
    ring(1.14,.06,.99,'fold')
    ring(1.21,-.78,.97,'fold')
  }
  // Estimate visibility across each radial section AFTER seating the
  // plate. Measure height above the local bed so a curved nail alone
  // cannot cast a false shadow. Both banks shade the bottom of the fold.
  let occlusion
  function foldOcclusion(){
    const shadow=new Float32Array(vertex.length/3)
    const relief=Float32Array.from(shadow,(_,i)=>{
      const u=vertex[3*i]/width,v=vertex[3*i+1]/half
      return vertex[3*i+2]-(xx*u*u+xy*u*v+yy*v*v)
    })
    for(let j=0;j<N;j++){
      const closed=(1-smooth(-.04,.4,profile[j][1]))*(.65+.35*Math.abs(profile[j][0]))
      if(!closed)continue
      const plate=plateRows.map(row=>row+j),skin=foldRows.map(row=>row+j)
      function horizon(i,bank){
        const h=relief[i]
        let highest=0
        for(const k of bank){
          const dz=relief[k]-h
          if(dz<=0)continue
          const dx=vertex[3*k]-vertex[3*i],dy=vertex[3*k+1]-vertex[3*i+1]
          const r2=dx*dx+dy*dy
          // Finite reach avoids tinting the exposed face of the plate.
          const view=dz/Math.sqrt(r2+dz*dz+1e-8)/(1+r2/1.44e-6)
          highest=Math.max(highest,view)
        }
        return highest
      }
      for(const i of plate)shadow[i]=closed*horizon(i,skin)
      for(const i of skin)shadow[i]=closed*.5*(horizon(i,plate)+horizon(i,skin))
    }
    return shadow
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertex,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(tri)
  geo.computeVertexNormals()
  // Where the plate passes into living skin, use the fitted bed's tangent
  // to soften the submillimetre crease. Keep the exposed free edge sharp.
  const normal=geo.attributes.normal,n=new V(),bedNormal=new V()
  for(let i=0;i<blend.length;i++)if(blend[i]){
    const u=vertex[3*i]/width,v=vertex[3*i+1]/half
    bedNormal.set(-(2*xx*u+xy*v)/width,-(xy*u+2*yy*v)/half,1).normalize()
    n.fromBufferAttribute(normal,i).lerp(bedNormal,blend[i]).normalize()
    normal.setXYZ(i,n.x,n.y,n.z)
  }
  geo.addGroup(0,split,0)
  if(split<tri.length)geo.addGroup(split,tri.length-split,1)
  // Cache shape-dependent shading. A negative edge mix marks the cuticle
  // so a local skin edit can repaint both materials on the same geometry.
  const gloss=(c.toePlateGloss??0)*.01
  function paint(look,enamel,load){
    const creator=look.skinSource==='creator'&&look.creatorSkin?.Skin
    const local=c.toePlateTint>0
    const polish=local?new T.Color().setRGB(c.toePlateRed/255,c.toePlateGreen/255,c.toePlateBlue/255,T.SRGBColorSpace):creator?new T.Color().fromArray(creator.ToenailTintColor):new T.Color(look.nailColor??'#edc5b7')
    const tint=sat((local?c.toePlateTint*.01:creator?creator.ToenailTintIntensity:(look.nailTint??18)*.01)+q('Polish')*.01)
    const detail=look.footDetail?.[map.side]
    const skin=new T.Color(look.skin??'#e7bbaa')
    const lip=footTone(skin.clone().multiply(new T.Color(1.02,.90,.86)),detail)
    const blush=(detail?.cuticleWarmth??0)*.01
    lip.multiply(new T.Color(1+.07*blush,1-.20*blush,1-.16*blush))
    const shadeFold=foldRows.length&&sat((detail?.nailOcclusion??0)*.01)
    if(shadeFold)occlusion??=foldOcclusion()
    const bare=1-tint
    const nail=footTone(skin.lerp(new T.Color('#efbbac'),.36),detail)
    const scatter=nail.clone().multiply(new T.Color(1.16,1.26,1.29))
    const bed=bedResponse(nail.clone().multiply(new T.Color(.92,.69,.75)),scatter,thick*1000,load)
    const moon=nail.clone().multiply(new T.Color(1.38,1.58,1.65))
    const matte=sat(-2*gloss)
    const free=nail.clone().lerp(new T.Color('#fff3df'),.76*(1-.31*matte))
    // A tint is an optical layer over the nail. Leave the living fold
    // uncovered and keep full polish independent of the underlying tissue.
    free.lerp(polish,tint)
    const attr=geo.attributes.color
    const color=new T.Color()
    for(let i=0;i<weights.length;i+=4){
      if(weights[i+1]<0)color.copy(lip)
      else color.copy(bed).lerp(moon,weights[i+3]).lerp(polish,tint)
        .lerp(lip,weights[i+2]*(1-tint*tint)).lerp(free,weights[i+1])
      // Approximate warm light returning from the skin in the recess.
      // Pigment and polish stay independent of the contact attenuation.
      const depth=shadeFold&&occlusion[i/4]*shadeFold
      if(depth){
        color.r*=Math.exp(-.88*depth)
        color.g*=Math.exp(-1.89*depth)
        color.b*=Math.exp(-1.71*depth)
      }
      color.multiplyScalar(weights[i])
      attr.setXYZ(i/4,color.r,color.g,color.b)
    }
    attr.needsUpdate=true
    enamel.normalScale.setScalar(.13+.56*bare)
    enamel.roughness=sat((creator?creator.ToenailRoughness:.39-.14*tint)-.26*gloss+.15*matte)
    const coat=sat(.34+.54*tint+gloss)*(1-.85*matte)
    if((coat>0)!==(enamel.clearcoat>0))enamel.needsUpdate=true
    enamel.clearcoat=coat
    enamel.clearcoatRoughness=sat(.19-.046*tint-.14*gloss+.22*matte)
    enamel.metalness=creator?creator.ToenailMetallic:0
  }
  return {geo,paint}
}

export function disposeToePlates(mesh){
  attachments.get(mesh)?.dispose()
}

export function createToePlates({body,mesh,rest,look={},digits={},geometry=mesh.geometry,enabled}){
  disposeToePlates(mesh)
  const features=geometry.attributes.features
  const group=new T.Group()
  group.name='Toe nail plates'
  group.userData.footDetail=true
  const plates=[],prior=[]
  const light=enamelLight()
  const layer=new T.MeshStandardMaterial({name:'Nail folds',roughness:.58,vertexColors:true})
  const sideControls=Object.fromEntries(sides.map(s=>[s,controlsFor(digits,s,'plates')??{}]))
  const clay=look.clothing===false&&look.shade&&look.shade!=='studio'
  const maps=clay?{}:enamelMaps()
  for(const map of registration(body)){
    const c=sideControls[map.side]
    if(!(enabled??!!c.toePlates))continue
    const {geo,paint}=plateShape(map,rest,c)
    const enamel=new T.MeshPhysicalMaterial({name:'Nail enamel',vertexColors:true,...maps})
    const plate=new T.Mesh(geo,clay?[mesh.material,mesh.material]:[enamel,layer])
    plate.name=map.side+' '+map.id+' nail'
    plate.userData.toeJoint=map.id+'_02_'+(map.side==='left'?'l':'r')
    plate.matrixAutoUpdate=false
    plate.castShadow=plate.receiveShadow=true
    group.add(plate)
    plates.push({plate,map,enamel,paint,axes:[new V(),new V(),new V()]})
    if(features)for(const i of map.mask){
      prior.push([i,features.getW(i)])
      features.setW(i,0)
    }
  }
  if(features)features.needsUpdate=true
  mesh.add(group)
  function update(positions){
    const minYBySide={left:Infinity,right:Infinity}
    for(const {plate,map,axes} of plates){
      const m=frame(measure(map,positions,axes),plate.matrix).elements
      plate.matrixWorldNeedsUpdate=true
      const p=plate.geometry.attributes.position.array
      let min=minYBySide[map.side]
      for(let i=0;i<p.length;i+=3)min=Math.min(min,p[i]*m[1]+p[i+1]*m[5]+p[i+2]*m[9]+m[13])
      minYBySide[map.side]=min
    }
    return {minYBySide,minY:Math.min(minYBySide.left,minYBySide.right)}
  }
  function dispose(){
    if(attachments.get(mesh)!==api)return
    group.removeFromParent()
    for(const {plate,enamel} of plates){plate.geometry.dispose();enamel.dispose()}
    maps.normalMap?.dispose()
    maps.roughnessMap?.dispose()
    layer.dispose()
    if(features){
      for(const [i,value] of prior)features.setW(i,value)
      features.needsUpdate=true
    }
    attachments.delete(mesh)
  }
  let finish
  function recolor(look,pressure){
    light(look,plates)
    const skin=look.skinSource==='creator'&&look.creatorSkin?.Skin
    const polish=skin?[skin.ToenailTintColor,skin.ToenailTintIntensity,skin.ToenailMetallic,skin.ToenailRoughness]:[look.nailColor,look.nailTint]
    const {left,right}=look.footDetail??{}
    const key=JSON.stringify([polish,look.skin,left?.lightness,left?.saturation,left?.cuticleWarmth,left?.nailOcclusion,right?.lightness,right?.saturation,right?.cuticleWarmth,right?.nailOcclusion])
    for(const plate of plates){
      let load=plate.load??0
      if(pressure!==undefined){
        load=0
        if(pressure)for(const i of plate.map.pad)load=Math.max(load,pressure[i]||0)
        // Limit vertex uploads when the solver jitters at resting contact.
        load=Math.round(64*sat(load))/64
      }
      if(key!==finish||plate.load!==load)plate.paint(look,plate.enamel,load)
      plate.load=load
    }
    finish=key
  }
  recolor(look)
  const api={update,recolor,dispose,group,rest}
  attachments.set(mesh,api)
  update(rest)
  return api
}

export function recolorToePlates(mesh,look){
  attachments.get(mesh)?.recolor(look)
}

export function syncToePlates({body,mesh,m,look,geometry}){
  const digits=m.digits??{}
  if(body.engine!=='epic'||!sides.some(s=>digits[s]?.toePlates??digits.toePlates)||
    (look.clothing!==false&&(look.stockings>0||look.fittedStockings))||look.shade==='wire'){
    disposeToePlates(mesh)
    return
  }
  const key=JSON.stringify([sides.map(s=>controlsFor(digits,s,'plates')),look.clothing,look.shade])
  let api=attachments.get(mesh)
  // A pose-only update may allocate a fresh rest buffer. Avoid rebuilding all
  // ten meshes when the actual local samples have stayed the same.
  if(!api||api.key!==key||(api.rest!==m.restPositions&&registration(body).some(({indices,faces})=>{
    const differs=k=>api.rest[k]!==m.restPositions[k]||api.rest[k+1]!==m.restPositions[k+1]||api.rest[k+2]!==m.restPositions[k+2]
    return indices.some(differs)||faces?.some(i=>differs(3*i))
  }))){
    api=createToePlates({body,mesh,rest:m.restPositions,digits,look,geometry})
    api.key=key
  }
  api.recolor(look,m.footPressure??m.dynamics?.pressure??null)
  api.update(m.positions)
}
