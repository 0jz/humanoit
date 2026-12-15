// Surface hinges for DNA meshes whose lesser toes have only two native
// phalanges. All bands follow vertex identity, including in a rolled pose.
import {Quaternion,Vector3} from 'three'
import {smooth,clamp} from '../math/mesh.js'
import {toes,controlsFor} from './controls.js'
import {createNailMask} from './nails.js'
import {createToeSurfaceContact,webLimit} from './toe-contact.js'
import {createFootContact} from './foot-contact.js'

const rad=Math.PI/180
const bell=x=>Math.exp(-x*x)
const point=(p,k)=>new Vector3().fromArray(p,k)
const quat=(p,i)=>new Quaternion().fromArray(p,4*i).normalize()
const axis=(q,index,sign=1)=>new Vector3().setComponent(index,sign).applyQuaternion(q)
const move=(p,k,v,a)=>{
  p[k]+=a*v.x;p[k+1]+=a*v.y;p[k+2]+=a*v.z
}

function prepare(data,side,sign){
  const {anchor,jointNames,jointBase,jointRotation,offsets,jointIds,weights}=data
  const bone=name=>jointNames.indexOf(name+(sign>0?'_l':'_r'))
  const foot=bone('foot'),ball=bone('ball')
  const rays=toes.map((id,d)=>{
    const tip=bone(id+'_02'),base=bone(id+'_01')
    const inv=quat(jointRotation,tip).invert()
    return {id,d,tip,base,inv,origin:point(jointBase,3*tip).multiplyScalar(.01),
      length:[.030,.030,.028,.024,.019][d],surface:[],walls:[[],[]],edges:[[],[]]}
  })
  const sole=[]
  for(let i=0,k=0;k<anchor.length;i++,k+=3){
    const x=anchor[k]*sign,y=anchor[k+1],z=anchor[k+2]
    if(x<=0||y>.111)continue
    const fore=z+.22*(x-.15)
    const arch=bell((fore-.057)/.041)*smooth(.102,.051,y)*smooth(.194,.128,x)
    const fan=clamp((x-.155)/.051,-1,1)*smooth(.028,.155,fore)*smooth(.101,.053,y)
    const plantar=smooth(.027,.008,y)
    const crease=z+.43*(x-.155)
    const ballFold=(bell((crease-.145)/.0035)-.36*bell((crease-.138)/.005))*plantar
    const instep=bell((fore-.042)/.006)*smooth(.045,.071,y)*smooth(.102,.083,y)
    sole.push({k,arch,fan,ballFold,instep})
    if(z<.086)continue
    for(const ray of rays){
      let influence=0
      for(let m=offsets[i];m<offsets[i+1];m++){
        const id=jointIds[m]
        if(id===ray.base||id===ray.tip)influence+=weights[m]
      }
      if(influence<.005)continue
      const v=point(anchor,k).sub(ray.origin).applyQuaternion(ray.inv).multiplyScalar(sign)
      const t=v.x/ray.length
      // Keep the end rigid and bend the transition band behind the nail.
      const dip=smooth(.19,.60,t)*influence
      const pad=smooth(.002,-.007,v.y)
      const crease=pad*influence*(bell(v.x/.0026)-.45*bell((v.x-.004)/.003))
      const rayWeight=smooth(-.6,.35,t)*influence
      ray.surface.push({k,dip,crease,rayWeight})
      if(influence>.55&&t>-.88){
        const side=v.z>0?0:1
        const weight=smooth(.55,.96,influence)*smooth(.0004,.005,Math.abs(v.z))
          *smooth(-.88,-.15,t)*smooth(.50,-.12,t)*(ray.d===4?0:ray.d===0?.35:.83)
        const mobility=smooth(.65,.98,influence)*smooth(-.6,-.13,t)
        ray.walls[side].push({k,weight,mobility,space:0})
      }
      if(influence>.86&&t>.04){
        const lateral=v.z
        if(lateral>.001)ray.edges[0].push(k)
        if(lateral<-.001)ray.edges[1].push(k)
      }
    }
  }
  return {side,sign,foot,ball,rays,sole,baseline:quat(jointRotation,foot).invert()}
}

// Signed gap along the posed transverse axis. Opposite skin samples only
// constrain one another when their height and longitudinal positions agree.
function separate(p,{rays,guard,compliance},across,strength,gather){
  const gaps=[],offsets=[0,0,0,0,0]
  const {x,y,z}=across
  for(let d=0;d<4;d++){
    const a=rays[d],b=rays[d+1]
    let gap=-.01,nearest=-.014
    for(const i of a.edges[1])for(const j of b.edges[0]){
      const dx=p[j]-p[i],dy=p[j+1]-p[i+1],dz=p[j+2]-p[i+2]
      const along=x*dx+y*dy+z*dz
      if(along>=(gather?.01446:.01045))continue
      const offset=dx*dx+dy*dy+dz*dz-along*along
      const clearance=.00046-along-110*offset
      if(offset<.005**2)gap=Math.max(gap,clearance)
      // Avoid a sudden tug as a curling tip passes the contact radius.
      if(gather)nearest=Math.max(nearest,clearance)
    }
    gaps.push(gap)
    if(gather){
      // Spend free space between facing pads. Fade the pull for widely
      // splayed toes or when the opposing pad moves out of reach.
      const free=clamp(-nearest,0,.005)*smooth(.014,.009,-nearest)
      offsets[d+1]=offsets[d]-free
    }
  }
  if(gather){
    // The short fifth ray curls under the ball before its tip reaches
    // the fourth. Limit that whole edge while letting the hallux travel.
    const center=.8*offsets[2]+.2*offsets[3]
    const limit=clamp(-.55*gaps[3],0,.0018)
    for(let d=0;d<5;d++)offsets[d]=clamp(offsets[d]-center,-limit,.005)*gather
  }
  // Project the chain together so separating one pair does not push
  // its neighbour through the next toe. Allow clearance already present.
  for(let pass=0;pass<7;pass++)for(let j=0;j<4;j++){
    const d=pass%2?3-j:j
    const overlap=gaps[d]+offsets[d]-offsets[d+1]
    if(overlap<=0)continue
    offsets[d]-=.5*overlap
    offsets[d+1]+=.5*overlap
  }
  if(compliance&&offsets[4]<0)offsets[4]+=compliance*(guard(p,across,offsets[4])-offsets[4])
  for(const {d,surface} of rays){
    const offset=clamp(offsets[d],-.003,.003+.002*gather)*strength
    if(offset)for(const {k,rayWeight} of surface)move(p,k,across,offset*rayWeight)
  }
}

// A plumper shaft can fill a web without moving its nail or forcing
// neighboring toes apart. Reserve half of the distance for each wall.
// The transverse projection also accounts for unevenly sampled surfaces.
function fillWebs(p,rays,across,amount){
  const {x,y,z}=across
  for(let d=0;d<4;d++){
    const a=rays[d].walls[1],b=rays[d+1].walls[0]
    for(const v of a)v.space=.006
    for(const v of b)v.space=.006
    for(const v of a){
      const i=v.k
      for(const w of b){
        const j=w.k
        const dx=p[j]-p[i],dy=p[j+1]-p[i+1],dz=p[j+2]-p[i+2]
        const dist=dx*dx+dy*dy+dz*dz
        if(dist>.014**2)continue
        const span=dx*x+dy*y+dz*z
        const free=Math.max(0,span+88*(dist-span*span)-.00085)
        if(free<v.space)v.space=free
        if(free<w.space)w.space=free
      }
    }
    for(const v of a)move(p,v.k,across, .46*amount*v.weight*v.space)
    for(const v of b)move(p,v.k,across,-.46*amount*v.weight*v.space)
  }
}

export function createFootRig(data){
  const feet=[prepare(data,'left',1),prepare(data,'right',-1)]
  const contact=createFootContact(data)
  let nailMask
  function deform(out,values,{rest,ground=true}={}){
    const p=out.positions
    let changed=false
    const load={left:0,right:0}
    for(const leg of feet){
      const {side,sign,foot,ball,rays,sole,baseline}=leg
      leg.compliance=0
      const c=controlsFor(values,side,'pose')
      if(!c)continue
      if(c.toeCompliance&&data.triangles?.length){
        nailMask??=data.nailMask??createNailMask(data)
        leg.contact??=createToeSurfaceContact(data.triangles,rays,nailMask)
        leg.guard??=webLimit(rays[4])
        leg.compliance=c.toeCompliance*.01
      }
      const arch=c.archFlex,fan=c.metatarsalFan,folds=c.plantarFolds*.01
      const advanced=arch||fan||folds||c.toeSideFill||c.toeGather||c.padCompression||rays.some(({id})=>c[id+'Dip'])
      if(!advanced)continue
      changed=true
      load[side]=c.padCompression*.01
      const frame=quat(out.rotations,foot).multiply(rest?quat(rest.rotations,foot).invert():baseline)
      const up=axis(frame,1),width=axis(frame,0,sign)
      const across=axis(quat(out.rotations,ball),2,-sign)
      const archHeight=.042*Math.sin(arch*rad),fanWidth=.065*Math.sin(fan*rad)
      const bend=folds*smooth(3,42,Math.abs(c.ballFlex)+Math.abs(c.toeCurl)*.23+c.toeLift*.3)
      const shin=folds*smooth(6,35,Math.abs(c.ankleFlex)+Math.abs(arch))
      for(const {id,d,tip,surface,length} of rays){
        const angle=c[id+'Dip']??0
        if(!angle&&!folds)continue
        const q=quat(out.rotations,tip)
        const tangent=axis(q,0,sign),normal=axis(q,1,sign)
        const turn=new Quaternion().setFromAxisAngle(axis(q,2),-angle*rad)
        const root=point(out.joints,3*tip)
        let span=length
        if(angle&&rest){
          const start=point(rest.joints,3*tip),dir=axis(quat(rest.rotations,tip),0,sign)
          span=.55*length
          for(const {k,dip} of surface)if(dip>.8)span=Math.max(span,point(rest.positions,k).sub(start).dot(dir))
        }
        const pivot=root.addScaledVector(tangent,.395*span).addScaledVector(normal,-.0024)
        // On the two shortest toes a tightly closed fold has no room
        // for a second pushed-in crease on the opposing pad.
        const space=d>=3?smooth(33,12,c[id+'Ip']+c.toeCurl*.35):1
        const flex=folds*space*smooth(4,36,Math.abs(c[id+'Ip'])+Math.max(c.toeCurl,0)*.33+Math.abs(angle)*.5)
        const delta=new Vector3()
        for(const {k,dip,crease} of surface){
          if(d&&angle&&dip){
            delta.fromArray(p,k).sub(pivot).applyQuaternion(turn).add(pivot)
            p[k]+=(delta.x-p[k])*dip;p[k+1]+=(delta.y-p[k+1])*dip;p[k+2]+=(delta.z-p[k+2])*dip
          }
          if(flex&&crease)move(p,k,normal,flex*.00078*crease)
        }
      }
      for(const a of sole){
        const {k}=a
        move(p,k,up,archHeight*a.arch+.00125*bend*a.ballFold-.0011*shin*a.instep)
        move(p,k,width,fanWidth*a.fan)
      }
      const strength=smooth(0,2,Math.max(Math.abs(arch),Math.abs(fan)*4,folds*20,load[side]*20,c.toeGather,
        ...rays.map(({id})=>Math.abs(c[id+'Dip']||0))))
      separate(p,leg,across,strength,c.toeGather*.01)
      if(c.toeSideFill)fillWebs(p,rays,across,c.toeSideFill*.01)
    }
    if(out.footPressure)delete out.footPressure
    if(changed&&ground){
      let min=Infinity
      for(let k=1;k<p.length;k+=3)min=Math.min(min,p[k])
      if(min){
        for(let k=1;k<p.length;k+=3)p[k]-=min
        for(let k=1;k<out.joints.length;k+=3)out.joints[k]-=min
      }
      if(load.left||load.right){
        contact.apply(p,load)
        // Pressure belongs to this pose. The next call reuses the scratch map.
        out.footPressure=contact.pressure.slice()
      }
    }
    for(const leg of feet)if(leg.compliance)leg.contact(p,leg.compliance,ground)
    return out
  }
  return deform
}
