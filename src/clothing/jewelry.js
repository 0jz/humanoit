import {BufferAttribute,BufferGeometry,Group,Matrix4,Mesh,Quaternion,Vector3} from 'three'
import {fingers} from '../extremities/controls.js'
import {digitSurface} from '../extremities/measure.js'
import {jewelryDesign} from './jewelry-design.js'
import {createMetal,updateMetal} from './metal.js'

const point=(p,i)=>new Vector3().fromArray(p,i*3)
const ankles=new WeakMap()
function ankleEdges({anchor,topology},sign){
  if(!ankles.has(anchor))ankles.set(anchor,{})
  const cache=ankles.get(anchor)
  if(cache[sign])return cache[sign]
  const edges=[]
  for(let i=0;i<anchor.length/3;i++){
    if(anchor[i*3]*sign<=0||anchor[i*3+1]>.30)continue
    for(let k=topology.offsets[i];k<topology.offsets[i+1];k++){
      const j=topology.neighbors[k]
      if(j>i)edges.push(i,j)
    }
  }
  return cache[sign]=edges
}

const tau=2*Math.PI,N=48
const directions=Array.from({length:N},(_,i)=>[Math.sin(i*tau/N),Math.cos(i*tau/N)])
// Cut only the target's skin edges, even if two fingers touch. Wrap the
// section with supporting planes so the metal bridges tendons and creases.
function section(edges,p,origin,axis,right,front,level){
  const a=new Vector3(),b=new Vector3(),support=new Float64Array(N).fill(-Infinity)
  for(let i=0;i<edges.length;i+=2){
    a.fromArray(p,3*edges[i]).sub(origin)
    b.fromArray(p,3*edges[i+1]).sub(origin)
    const u=a.dot(axis)-level,v=b.dot(axis)-level
    if(u*v>0||Math.abs(u-v)<1e-9)continue
    a.lerp(b,u/(u-v))
    const x=a.dot(right),z=a.dot(front)
    for(let k=0;k<N;k++){
      const d=directions[k]
      support[k]=Math.max(support[k],x*d[0]+z*d[1])
    }
  }
  return support
}
function contour(support,x,z,pad){
  const radii=new Float64Array(N)
  for(let i=0;i<N;i++){
    let radius=Infinity
    for(let j=-N/4+1;j<N/4;j++){
      const k=(i+j+N)%N,[u,v]=directions[k]
      radius=Math.min(radius,(support[k]-u*x-v*z+pad)/directions[(j+N)%N][1])
    }
    radii[i]=radius
  }
  return radii.map((r,i)=>(6*r+4*(radii[(i+1)%N]+radii[(i+N-1)%N])+radii[(i+2)%N]+radii[(i+N-2)%N])/16)
}

function fitJewelry(body,frame,item,side,design,geometry){
  const sign=side==='left'?1:-1,suffix='_'+side[0],{digit}=item
  const hand=fingers.includes(digit),fit=item.regions.whole.fit
  const {chain,edges}=digit?digitSurface(body,hand?'Hands':'Feet',side,digit):
    {chain:['foot','calf'].map(name=>body.jointNames.indexOf(name+suffix)),edges:ankleEdges(body,sign)}
  const [start,end]=chain,joint=digit?start:end
  const origin=point(frame.joints,start),axis=point(frame.joints,end).sub(origin)
  // The lesser toes emerge from the web quite close to their first hinge.
  const along=!digit?.056+.22*fit.height/100:hand?.39+.43*fit.height/100:
    digit==='bigtoe'?.71+.43*fit.height/100:.86+.36*fit.height/100
  origin.addScaledVector(axis,along)
  axis.normalize()
  const q=new Quaternion().fromArray(frame.rotations,joint*4).normalize()
  const front=new Vector3(0,digit?sign:-sign,0).applyQuaternion(q)
  const right=new Vector3().crossVectors(axis,front).normalize()
  front.crossVectors(right,axis)
  const cut=y=>section(edges,frame.positions,origin,axis,right,front,y)
  const center=cut(0)
  const x=(center[N/4]-center[3*N/4])/2,z=(center[0]-center[N/2])/2
  const radius=(center[0]+center[N/4]+center[N/2]+center[3*N/4])/4
  if(!(radius>.001&&Number.isFinite(radius)))throw Error('No complete skin section for '+item.name+' on the '+side+' side.')
  const scale=fit.scale/100
  const span=radius*design.span*scale
  const pad=fit.clearance*.001
  const mid=contour(center,x,z,pad)
  const ends=[-span,span].map(y=>{
    const outer=cut(y)
    // At the toe web the lower surface may be shared with another toe.
    // Keep the band round there instead of flattening it into the web.
    return contour(outer.map((r,i)=>Math.max(center[i]-radius*.055,Math.min(center[i]+radius*.13,r))),x,z,pad)
  })
  origin.addScaledVector(right,x).addScaledVector(front,z)
  const pos=geometry.attributes.position
  const turn=(fit.turn??0)*Math.PI/180
  for(let i=0;i<design.points.length;i++){
    const [u,v,h]=design.points[i],angle=u+turn,y=v*radius*scale
    const k=(angle/tau+2)*N,a=Math.floor(k)%N,b=(a+1)%N,t=k-Math.floor(k)
    const end=ends[Number(y>0)],s=Math.min(1,Math.abs(y)/span)
    const r=(mid[a]*(1-t)+mid[b]*t)*(1-s)+(end[a]*(1-t)+end[b]*t)*s+h*fit.thickness*.001
    const dx=r*Math.sin(angle),dz=r*Math.cos(angle)
    pos.setXYZ(i,origin.x+axis.x*y+right.x*dx+front.x*dz,
      origin.y+axis.y*y+right.y*dx+front.y*dz,origin.z+axis.z*y+right.z*dx+front.z*dz)
  }
  pos.needsUpdate=true
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  // Bind once in the neutral joint frame. A bent fingertip can cross the
  // proximal section a second time and must never expand a rigid ring.
  const inverse=new Matrix4().makeRotationFromQuaternion(q).setPosition(point(frame.joints,joint)).invert()
  geometry.applyMatrix4(inverse)
  const mandrel=new Matrix4().makeBasis(right,axis,front).setPosition(origin)
    .multiply(new Matrix4().makeRotationY(turn)).scale(new Vector3(radius,radius*scale,radius))
  const projection=mandrel.premultiply(inverse).invert()
  return {joint,projection,contactShade:.78*Math.exp(-pad/(radius*.14))}
}

export function jewelryGeometry(design){
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new BufferAttribute(new Float32Array(design.points.length*3),3))
  geometry.setIndex(design.faces)
  geometry.addGroup(0,design.faces.length,0)
  return geometry
}

export function createJewelry(body,identity){
  const group=new Group(),pieces=new Map()
  let design,current,pattern,signature
  function remove(side,mesh){
    group.remove(mesh)
    mesh.geometry.dispose()
    mesh.material[0].dispose()
    pieces.delete(side)
  }
  function update(frame,item){
    current=item
    const {roundness}=item.regions.whole.fit
    const source=item.accessory.design
    if(source!==pattern){
      const next=JSON.stringify(source)
      if(next!==signature){
        pieces.forEach((mesh,side)=>remove(side,mesh))
        design=null
        signature=next
      }
      pattern=source
      group.accessoryPattern=source
      group.accessoryKey=signature
    }
    if(design?.roundness!==roundness)design=jewelryDesign(source,roundness)
    const model=identity?.()??frame
    const rest=model.restPositions?{positions:model.restPositions,joints:model.restJoints,rotations:model.restRotations}:model
    const key=JSON.stringify([item.digit,item.regions.whole.fit])
    for(const side of ['left','right']){
      let mesh=pieces.get(side)
      if(item.side!=='both'&&item.side!==side){
        if(mesh)remove(side,mesh)
        continue
      }
      const finish=item.regions.whole.material
      if(!mesh){
        mesh=new Mesh(jewelryGeometry(design),[createMetal(finish)])
        mesh.castShadow=mesh.receiveShadow=true
        mesh.userData.side=side
        pieces.set(side,mesh)
        group.add(mesh)
      }
      mesh.name=item.side==='both'?side:item.name
      if(mesh.cut!==key||mesh.rest!==rest.positions){
        Object.assign(mesh,fitJewelry(body,rest,item,side,design,mesh.geometry))
        mesh.userData.jewelryJoint=body.jointNames[mesh.joint]
        mesh.rest=rest.positions
        mesh.cut=key
      }
      mesh.position.fromArray(frame.joints,mesh.joint*3)
      mesh.quaternion.fromArray(frame.rotations,mesh.joint*4).normalize()
      mesh.updateMatrix()
      updateMetal(mesh.material[0],finish)
    }
  }
  function pick({object,face}){
    const side=object?.userData.side
    if(side&&object===pieces.get(side))return {region:'whole',side:side[0],index:face.a}
  }
  function previewSurface(){
    if(current&&identity)update(identity(),current)
  }
  return {group,update,previewSurface,pick,reset(){},dispose(){pieces.forEach((mesh,side)=>remove(side,mesh))}}
}
