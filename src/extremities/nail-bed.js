import {Vector3} from 'three'

// Store only triangles incident to the nail mask. A curled neighboring
// digit must never become a supporting surface for this plate.
export function bedTriangles(body,maps){
  if(!body.triangles)return
  const index=new Map()
  for(const map of maps){
    map.faces=[]
    for(const i of map.mask)index.set(i,map)
  }
  const tri=body.triangles
  for(let k=0;k<tri.length;k+=3){
    const a=tri[k],b=tri[k+1],c=tri[k+2]
    const map=index.get(a)??index.get(b)??index.get(c)
    if(map)map.faces.push(a,b,c)
  }
}

// The quadratic fit gives a smooth crown but can miss the shoulder of
// the nail by several tenths of a millimetre. Project onto the fitted
// triangles along the bed normal, once per rebuild in the neutral pose.
export function bedHeight(faces,positions,origin,x,y,z){
  if(!faces?.length)return null
  const local=new Map()
  const triangles=[]
  function point(i){
    let p=local.get(i)
    if(!p){
      const v=new Vector3().fromArray(positions,i*3).sub(origin)
      p=new Vector3(v.dot(x),v.dot(y),v.dot(z))
      local.set(i,p)
    }
    return p
  }
  for(let i=0;i<faces.length;i+=3){
    const a=point(faces[i]),b=point(faces[i+1]),c=point(faces[i+2])
    const u=b.clone().sub(a),v=c.clone().sub(a)
    const det=u.x*v.y-v.x*u.y
    if(Math.abs(det)>1e-12)triangles.push({a,u,v,det})
  }
  return (s,t)=>{
    let h=-Infinity
    for(const {a,u,v,det} of triangles){
      const dx=s-a.x,dy=t-a.y
      const l=(dx*v.y-dy*v.x)/det,m=(dy*u.x-dx*u.y)/det
      if(l>=-1e-7&&m>=-1e-7&&l+m<=1.0000001)h=Math.max(h,a.z+l*u.z+m*v.z)
    }
    return h
  }
}

// A single smooth correction around the perimeter travels through all
// layers, preserving the thickness of the plate and the cuticle groove.
export function fitBedRim(vertices,count,first,height){
  if(!height)return
  const gap=[]
  for(let i=0;i<count;i++){
    const k=3*(first+i)
    gap.push(Math.min(.00048,Math.max(0,height(vertices[k],vertices[k+1])+.000075-vertices[k+2])))
  }
  // Round the shoulders of a high spot without imprinting triangle edges.
  const lift=gap.map((v,i)=>Math.max(v,.72*gap[(i+1)%count],.72*gap[(i+count-1)%count]))
  return lift.map((v,i)=>(2*v+lift[(i+1)%count]+lift[(i+count-1)%count])*.25)
}
