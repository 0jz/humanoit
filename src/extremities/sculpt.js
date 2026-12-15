// Map anatomical controls to the fitted DNA skeleton and the welded surface.
// Prefixes include half-angle, joint-pad and tendon helper bones.
import {Quaternion,Vector3} from 'three'
import {clamp,smooth,topology,normals} from '../math/mesh.js'
import {controlsFor,fingers,toes} from './controls.js'

const bell=(v,c,r)=>Math.exp(-((v-c)**2)/(r*r))
const band=(v,a,b,c,d)=>smooth(a,b,v)*smooth(d,c,v)
const point=(a,k)=>new Vector3().fromArray(a,k)
const unit=(q,i,s)=>new Vector3().setComponent(i,s).applyQuaternion(q)
const dot=(p,v,o)=>(p.x-o.x)*v.x+(p.y-o.y)*v.y+(p.z-o.z)*v.z

function domain(data,hand,sign){
  const {anchor,jointNames,offsets,jointIds,weights}=data
  const tag=sign>0?'_l':'_r'
  const names=hand?fingers:toes
  const bone=key=>jointNames.indexOf(key+tag)
  const root=bone(hand?'hand':'foot')
  const digitOf=jointNames.map(name=>names.indexOf(name.split('_')[0]))
  const joints=[],vertices=[],pieces=names.map(()=>[])
  // Each surface sample carries the summed influence of each whole digit.
  // In the web spaces this retains the continuous blend across both sides.
  const influence=new Float32Array(5)
  for(let i=0,k=0;k<anchor.length;i++,k+=3){
    if(sign*anchor[k]<=0)continue
    if(hand?Math.abs(anchor[k])<.309:anchor[k+1]>.247)continue
    influence.fill(0)
    for(let j=offsets[i];j<offsets[i+1];j++){
      const d=digitOf[jointIds[j]]
      if(d!==-1)influence[d]+=weights[j]
    }
    const parts=[]
    for(let d=0;d<5;d++)if(influence[d]>.0001){
      parts.push([d,influence[d]])
      if(influence[d]>.55)pieces[d].push(k)
    }
    const x=Math.abs(anchor[k]),z=anchor[k+2]
    const crease=hand?0:band(z+.66*(x-.152),.103,.131,.168,.187)*smooth(.038,.019,anchor[k+1])
    vertices.push({k,parts,crease})
  }
  for(let i=1;i<jointNames.length;i++){
    const name=jointNames[i]
    if(!name.endsWith(tag))continue
    const d=digitOf[i]
    if(d<0&&!(hand?/^(hand|wrist|lowerarm)/:/^(foot|ball|ankle|calf)/).test(name))continue
    joints.push({k:i*3,parts:d<0?[]:[[d,1]]})
  }
  // Opposing surfaces at the base of the little toe are very close in
  // space but separated by several edge rings along the plantar fold.
  const web=[]
  if(!hand){
    const near=vertices.filter(({k})=>anchor[k+1]<.035&&Math.abs(anchor[k])>.171&&anchor[k+2]>.092)
    for(const {k:i} of near){
      const weight=band(Math.abs(anchor[i]),.181,.194,.207,.223)*band(anchor[i+2],.113,.127,.142,.157)*smooth(.028,.016,anchor[i+1])
      if(!weight)continue
      const ids=[],weights=[]
      let sum=0
      for(const {k:j} of near){
        const d=((anchor[i]-anchor[j])**2+(anchor[i+1]-anchor[j+1])**2+(anchor[i+2]-anchor[j+2])**2)/.011**2
        if(d>=1)continue
        ids.push(j);weights.push((1-d)**3);sum+=weights.at(-1)
      }
      const ridge=bell(Math.abs(anchor[i]),.197,.005)*bell(anchor[i+2],.133,.006)*bell(anchor[i+1],.012,.007)
      web.push({i,weight,ridge,ids:Uint32Array.from(ids),weights:Float32Array.from(weights,v=>v/sum)})
    }
  }
  return {hand,sign,names,bone,root,vertices,joints,pieces,web}
}

function digitFrame(rest,domain,d,controls){
  const {hand,sign,bone,names,pieces}=domain,id=names[d]
  const finger=hand&&d>0
  const ids=finger?[1,2,3]:hand?[2,3]:[1,2]
  const chain=ids.map(i=>bone(id+'_0'+i))
  const points=chain.map(i=>point(rest.joints,i*3))
  const last=points.at(-1)
  const q=new Quaternion().fromArray(rest.rotations,4*chain.at(-1)).normalize()
  const lateral=unit(q,2,sign)
  const tangent=unit(q,0,sign)
  const normal=unit(q,1,hand?sign:-sign)
  const lines=[]
  let start=0
  for(let k=0;k<points.length;k++){
    const origin=points[k],v=points[k+1]?.clone().sub(origin)??tangent
    const length=points[k+1]?v.length():Infinity
    v.normalize()
    // The cross product of two signed local axes loses the mirror sign.
    // Restore it so the right side uses the same normal as the pad center.
    const n=new Vector3().crossVectors(lateral,v).normalize().multiplyScalar(hand?sign:-sign)
    lines.push({origin,v,n,length,start})
    start+=length
  }
  const sample=new Vector3()
  let maxT=.005,low=Infinity,high=-Infinity,left=Infinity,right=-Infinity
  for(const k of pieces[d]){
    sample.fromArray(rest.positions,k)
    const t=dot(sample,tangent,last)
    maxT=Math.max(t,maxT)
    if(t<=.006)continue
    const y=dot(sample,normal,last),x=dot(sample,lateral,last)
    low=Math.min(low,y);high=Math.max(high,y)
    left=Math.min(left,x);right=Math.max(right,x)
  }
  const c=key=>controls[id+key]
  const width=c('Width')*.01,depth=c('Depth')*.01,taper=c('Taper')*.01
  const pad=c('Pad')*.001,nailLength=c('NailLength')*.01,nailWidth=c('NailWidth')*.01
  const offset=c('Offset')*.001,len=c('Length')*.01
  const cy=(low+high)*.5,cx=(left+right)*.5
  const ry=Math.max(.003,(high-low)*.5),rx=Math.max(.003,(right-left)*.5)
  const total=lines.at(-1).start+maxT
  const near=points[0]
  const knob=hand?controls.knuckleHeight*.001:0
  const center=new Vector3()
  function apply(p,delta,alpha,across,space){
    // A continuous medial axis, extending past the final joint, drives
    // longitudinal growth. Accessory joint centers use the same deformation.
    let closest=Infinity,seg=lines[0],u=0
    for(const line of lines){
      const v=clamp(dot(p,line.v,line.origin),0,line.length)
      const x=p.x-line.origin.x-v*line.v.x,y=p.y-line.origin.y-v*line.v.y,z=p.z-line.origin.z-v*line.v.z
      const dist=x*x+y*y+z*z
      if(dist<closest){closest=dist;seg=line;u=v}
    }
    const axial=seg.start+u
    const t=axial/total
    const progress=dot(p,lines[0].v,near)
    const root=smooth(hand?-.021:-.012,hand?.013:.012,progress)
    const growth=id==='littletoe'?smooth(.009,.028,progress):smooth(-.003,hand?.014:.021,progress)
    const x=dot(p,lateral,last)-cx
    const y=dot(p,seg.n,seg.origin)-cy
    const tip=smooth(.48,.98,t)
    const shapeWeight=alpha*root
    if(len){
      center.copy(seg.origin).addScaledVector(seg.v,u).sub(near)
      if(!hand)center.y=0
      delta.addScaledVector(center,len*growth*alpha)
    }
    if(space||offset)delta.addScaledVector(across,(space+offset)*alpha*smooth(hand?-.045:-.018,.021,progress))
    if(width||taper)delta.addScaledVector(lateral,x*(width-taper*tip)*shapeWeight)
    if(depth)delta.addScaledVector(seg.n,y*depth*shapeWeight)
    if(knob){
      const b=bell(axial,lines[1].start,.009)+.67*bell(axial,lines.at(-1).start,.007)+.8*bell(progress,0,.012)
      delta.addScaledVector(seg.n,-knob*b*smooth(.05,.75,-y/ry)*alpha)
    }
    if(t<.4)return
    const z=dot(p,tangent,last)/maxT
    const dorsal=-dot(p,normal,last)+cy
    if(pad){
      const padMask=bell(z,.67,.36)*smooth(.0,.78,-dorsal/ry)*bell(x,0,rx*.94)
      delta.addScaledVector(normal,pad*padMask*shapeWeight)
    }
    // The nail beds are continuous with the original mesh. Only warp their
    // dorsal, distal footprint and leave the free margin nearly stationary.
    if(nailLength||nailWidth){
      const bed=band(z,.14,.52,.90,1.02)*smooth(.11,.6,dorsal/ry)*smooth(1.02,.58,Math.abs(x/rx))
      delta.addScaledVector(tangent,(z-.92)*maxT*nailLength*shapeWeight*bed)
      delta.addScaledVector(lateral,x*nailWidth*shapeWeight*bed)
    }
  }
  return {apply,rx,width,offset}
}

function handWarp(rest,domain,c){
  const wrist=point(rest.joints,3*domain.root)
  const q=new Quaternion().fromArray(rest.rotations,4*domain.root).normalize()
  const axis=unit(q,0,domain.sign),across=unit(q,2,-domain.sign),pad=unit(q,1,domain.sign)
  const length=dot(point(rest.joints,3*domain.bone('middle_01')),axis,wrist)
  return {across,apply(p,delta){
    const t=dot(p,axis,wrist)/length,u=dot(p,across,wrist),v=dot(p,pad,wrist)
    if(t< -1.12)return
    const wristMask=bell(t,-.04,.41)*smooth(-1.12,-.5,t)
    const palm=smooth(-.27,.69,t)
    const depth=band(t,-.19,.42,.79,1.3)
    const thenar=bell(t,.48,.39)*bell(u,.022,.022)*smooth(-.006,.012,v)
    const outer=bell(t,.56,.42)*bell(u,-.025,.023)*smooth(-.006,.012,v)
    delta.addScaledVector(across,u*.01*(c.wristWidth*wristMask+c.palmWidth*palm))
    delta.addScaledVector(pad,v*.01*(c.wristDepth*wristMask+c.palmDepth*depth)+(c.thenar*thenar+c.hypothenar*outer)*.001)
    delta.addScaledVector(axis,c.palmLength*.01*length*smooth(.02,1.0,t))
  },axis}
}

function footWarp(rest,domain,c){
  const ankle=point(rest.joints,3*domain.root)
  const axis=point(rest.joints,3*domain.bone('ball')).sub(ankle)
  axis.y=0
  const length=axis.length();axis.normalize()
  const across=new Vector3(axis.z,0,-axis.x).multiplyScalar(domain.sign)
  return {across,apply(p,delta){
    const h=p.y/ankle.y,t=dot(p,axis,ankle)/length,u=dot(p,across,ankle)
    if(h>2.6)return
    const ankleMask=bell(h,1.12,.55)*smooth(2.45,1.72,h)
    const bone=bell(h,1.02,.22)*bell(t,-.013,.23)*smooth(.011,.026,Math.abs(u))
    const foot=smooth(1.11,.39,h)
    const heel=smooth(.38,-.04,t)*foot
    const mid=bell(t,.48,.3)*foot
    const ball=smooth(.44,.92,t)*foot
    const tip=smooth(.89,1.56,t)
    const front=c.forefootWidth*ball-c.forefootTaper*tip
    const width=c.ankleWidth*ankleMask+c.heelWidth*heel+c.archWidth*mid+front
    delta.addScaledVector(across,u*.01*width+c.ankleBone*.001*bone*Math.sign(u))
    delta.addScaledVector(axis,t*length*c.ankleDepth*.01*ankleMask-.001*c.heelDepth*smooth(-.13,-.41,t)*foot)
    const arch=bell(t,.48,.31)*smooth(.021,-.021,u)*smooth(.88,.10,h)
    delta.y+=c.archHeight*.001*arch+p.y*.01*c.ballDepth*bell(t,.946,.295)*foot
  }}
}

export function createDigitSculpt(data){
  const sites=[1,-1].map(sign=>[domain(data,true,sign),domain(data,false,sign)])
  const {neighbors,offsets}=data.topology??topology(data.anchor.length/3,data.triangles)
  const temp=new Float32Array(data.anchor.length)
  return function sculpt(rest,settings={}){
    const controls=['left','right'].map(side=>controlsFor(settings,side,'shape'))
    if(!controls.some(Boolean))return rest
    const positions=rest.positions.slice(),joints=rest.joints.slice()
    const p=new Vector3(),delta=new Vector3()
    for(let h=0;h<2;h++){
      const c=controls[h]
      if(!c)continue
      for(const site of sites[h]){
        const {hand}=site
        const frame=hand?handWarp(rest,site,c):footWarp(rest,site,c)
        const columns=site.names.map((_,i)=>digitFrame(rest,site,i,c))
        const spacing=(hand?c.fingerSpacing:c.toeSpacing)*.001
        const spread=hand?[.95,1.5,.5,-.5,-1.5]:[-2,-1,0,1,2]
        const spaces=spread.map(v=>v*spacing)
        if(!hand){
          // Thickening an individual toe displaces both neighbours. Preserve
          // the requested offset and let the remaining rays yield outward.
          const pad=columns.map(({rx,width,offset},d)=>{
            const id=site.names[d]
            const change=Math.max(0,width-.006*c[id+'Taper'])
            const pressure=Math.min(1,Math.abs(width)*12+Math.abs(offset)*1e3+
              .1*(Math.abs(c[id+'Taper'])+Math.abs(c[id+'Length'])+Math.abs(c[id+'Depth'])+Math.abs(c[id+'NailWidth']))+
              Math.abs(c[id+'Pad'])+Math.abs(c.forefootWidth)*.08+Math.abs(c.forefootTaper)*.08+Math.abs(c.toeSpacing))
            return rx*change+.00038*pressure+.000049*Math.abs(c[id+'Length'])
          })
          const per=columns.map(({offset},i)=>spaces[i]+offset)
          const raw=per.slice()
          for(let i=1;i<5;i++){
            const gap=pad[i-1]+pad[i]
            const needed=gap-Math.max(0,per[i]-per[i-1])
            if(needed>0){
              for(let j=0;j<5;j++)per[j]+=(j<i?-.5:.5)*needed
            }
          }
          for(let i=1;i<5;i++){
            const deficit=pad[i-1]+pad[i]-(per[i]-per[i-1])
            if(deficit<=0)continue
            const a=columns[i-1].offset,b=columns[i].offset
            const fraction=a>0?.1:b<0?.9:.5
            for(let j=0;j<5;j++)per[j]+=(j<i?-fraction:1-fraction)*deficit
          }
          for(let i=0;i<5;i++)spaces[i]+=per[i]-raw[i]
        }
        function move(src,dest,{k,parts},mesh){
          p.fromArray(src,k);delta.set(0,0,0)
          frame.apply(p,delta)
          for(const [d,w] of parts){
            columns[d].apply(p,delta,w,frame.across,spaces[d])
            if(hand&&d===0){
              delta.addScaledVector(frame.across,w*c.thumbPlacement*.001)
              delta.addScaledVector(frame.axis,w*c.thumbReach*.001)
            }
          }
          if(!hand&&mesh&&delta.y<0)delta.y*=smooth(0,.007,p.y)
          dest[k]=p.x+delta.x;dest[k+1]=p.y+delta.y;dest[k+2]=p.z+delta.z
        }
        for(const v of site.vertices)move(rest.positions,positions,v,true)
        for(const b of site.joints)move(rest.joints,joints,b,false)
        // Smooth only the displacement, never the high-frequency source.
        const src=rest.positions
        for(const {k} of site.vertices){
          const i=k/3,end=offsets[i+1]
          let x=0,y=0,z=0
          for(let q=offsets[i];q<end;q++){
            const j=neighbors[q]*3
            x+=positions[j]-src[j];y+=positions[j+1]-src[j+1];z+=positions[j+2]-src[j+2]
          }
          const f=.36/(end-offsets[i])
          temp[k]=positions[k]+.36*(src[k]-positions[k])+f*x
          temp[k+1]=positions[k+1]+.36*(src[k+1]-positions[k+1])+f*y
          temp[k+2]=positions[k+2]+.36*(src[k+2]-positions[k+2])+f*z
        }
        for(const {k} of site.vertices){
          positions[k]=temp[k];positions[k+1]=temp[k+1];positions[k+2]=temp[k+2]
        }
        if(hand)continue
        // The ball-to-toe web is a folded, tightly sampled surface. Transport
        // changes over the fold instead of abruptly switching bones there.
        for(let pass=0;pass<9;pass++)for(const {k,crease} of site.vertices){
          if(!crease)continue
          const i=k/3,end=offsets[i+1]
          let x=0,y=0,z=0
          for(let q=offsets[i];q<end;q++){
            const j=neighbors[q]*3
            x+=positions[j]-src[j];y+=positions[j+1]-src[j+1];z+=positions[j+2]-src[j+2]
          }
          const w=crease*.96,f=w/(end-offsets[i])
          positions[k]=temp[k]+w*(src[k]-temp[k])+f*x
          positions[k+1]=temp[k+1]+w*(src[k+1]-temp[k+1])+f*y
          positions[k+2]=temp[k+2]+w*(src[k+2]-temp[k+2])+f*z
        }
        for(const {i,ids,weights,weight,ridge} of site.web){
          let x=0,y=0,z=0,bx=0,by=0,bz=0
          const anchor=data.anchor
          for(let a=0;a<ids.length;a++){
            const j=ids[a],r=weights[a]
            x+=(positions[j]-src[j])*r;y+=(positions[j+1]-src[j+1])*r;z+=(positions[j+2]-src[j+2])*r
            bx+=(src[j]-anchor[j])*r;by+=(src[j+1]-anchor[j+1])*r;bz+=(src[j+2]-anchor[j+2])*r
          }
          const pressure=.46*ridge*smooth(0,.00016,Math.abs(x)+Math.abs(y)+Math.abs(z))
          x+=pressure*(anchor[i]+bx-src[i])
          y+=pressure*(anchor[i+1]+by-src[i+1])
          z+=pressure*(anchor[i+2]+bz-src[i+2])
          temp[i]=positions[i]+weight*(src[i]+x-positions[i])
          temp[i+1]=positions[i+1]+weight*(src[i+1]+y-positions[i+1])
          temp[i+2]=positions[i+2]+weight*(src[i+2]+z-positions[i+2])
        }
        for(const {i} of site.web){
          positions[i]=temp[i];positions[i+1]=temp[i+1];positions[i+2]=temp[i+2]
        }
      }
    }
    return {...rest,positions,joints,normals:normals(positions,data.triangles)}
  }
}
