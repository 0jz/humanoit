import {Vector3} from 'three'
import {clamp,smooth} from '../math/mesh.js'

// Material coordinates on the fitted, unposed mesh. Each edit scales
// a local cross-section about its own center. No displacement of the
// skeleton, no global change to the clearance allocated to other toes.
export function toeSections(positions,piece,adjacency,base,joint,tangent,across,sign,shaft,knuckle,pulp,bias){
  if(!(shaft||knuckle||pulp||bias)||!piece.length)return null
  const v=new Vector3()
  let reach=0
  for(const k of piece)reach=Math.max(reach,v.fromArray(positions,k).sub(joint).dot(tangent))
  if(reach<.001)return null
  const axis=joint.clone().sub(base).addScaledVector(tangent,reach)
  const end=axis.length()
  axis.normalize()
  const hinge=v.subVectors(joint,base).dot(axis)
  if(hinge<.001||end-hinge<.001)return null
  const side=across.clone().addScaledVector(axis,-axis.dot(across)).normalize()
  const up=new Vector3().crossVectors(axis,side).multiplyScalar(sign)
  const tip=end-hinge
  const stations=[0,.60*hinge,hinge,hinge+.32*tip,hinge+.69*tip,end]
  const scales=[0,shaft,knuckle,.42*knuckle+.58*pulp,pulp,pulp]
  const {neighbors,offsets}=adjacency
  // Intersect edges, not a band of vertices: the latter depends on
  // tessellation density and drifts toward the larger neighboring section.
  const a=new Vector3(),b=new Vector3()
  const slices=stations.map(t=>{
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity
    for(const k of piece){
      a.fromArray(positions,k).sub(base)
      const z=a.dot(axis)
      for(let j=offsets[k/3];j<offsets[k/3+1];j++){
        b.fromArray(positions,3*neighbors[j]).sub(base)
        const w=b.dot(axis)
        if(z===w||t<Math.min(z,w)||t>Math.max(z,w))continue
        v.lerpVectors(a,b,(t-z)/(w-z))
        const x=v.dot(side),y=v.dot(up)
        left=Math.min(left,x);right=Math.max(right,x)
        bottom=Math.min(bottom,y);top=Math.max(top,y)
      }
    }
    if(!(right>left))return null
    return {x:(left+right)*.5,y:(top+bottom)*.5,rx:(right-left)*.5,ry:(top-bottom)*.5}
  })
  // The web and terminal vertex may not have complete sections. Continue
  // the closest measured diameter there, fading its influence at both ends.
  if(!slices.some(Boolean))return null
  for(let j=1;j<slices.length;j++)slices[j]??=slices[j-1]
  for(let j=slices.length-2;j>=0;j--)slices[j]??=slices[j+1]
  return (point,delta,weight)=>{
    v.subVectors(point,base)
    const t=v.dot(axis)
    if(t<=0||t>=end)return
    let i=0
    while(stations[i+1]<t)i++
    const q=smooth(stations[i],stations[i+1],t)
    const lo=slices[i],hi=slices[i+1]
    const x=v.dot(side)-(lo.x+q*(hi.x-lo.x))
    const y=v.dot(up)-(lo.y+q*(hi.y-lo.y))
    const u=x/Math.max(.002,lo.rx+q*(hi.rx-lo.rx))
    const h=y/Math.max(.002,lo.ry+q*(hi.ry-lo.ry))
    // A broader pulp extends around the sides and underneath the nail.
    // Bias changes the two half-widths in opposite directions, with zero
    // shear on the axis. Preserve the dorsal bed through the transition.
    const distal=smooth(hinge,hinge+.58*tip,t)
    const bed=1-smooth(hinge-.08*tip,hinge+.24*tip,t)*smooth(.02,.56,h)
    const scale=scales[i]+q*(scales[i+1]-scales[i])+bias*distal*clamp(u,-1,1)
    const fade=smooth(.03*hinge,.46*hinge,t)*smooth(end,end-.15*tip,t)
    delta.addScaledVector(side,x*.01*scale*weight*fade*bed)
  }
}
