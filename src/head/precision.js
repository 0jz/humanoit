// Absolute offsets from the fitted identity in the welded template frame (mm).
// The kernels have finite support. Solve all handles together so overlaps
// honour both edited targets and zero-displacement pins in the final mesh.
import {Matrix3,Vector3} from 'three'
import {JOINTS,HEAD} from './archive.js'

const clamp=(x,a,b)=>Math.min(b,Math.max(a,Number(x)||0))
export const maxPoints=160
function solve(a,n){
  // Row pivoting matters when the artist uses different radii on adjacent handles.
  for(let i=0;i<n;i++){
    let p=i
    for(let j=i+1;j<n;j++)if(Math.abs(a[j][i])>Math.abs(a[p][i]))p=j
    if(Math.abs(a[p][i])<1e-7)return false
    const r=a[p];a[p]=a[i];a[i]=r
    const f=r[i]
    for(let k=i;k<n+3;k++)r[k]/=f
    for(let j=0;j<n;j++)if(j!==i){
      const t=a[j],w=t[i]
      if(!w)continue
      for(let k=i;k<n+3;k++)t[k]-=r[k]*w
    }
  }
  return true
}

export function precisionLayer(db,anchor){
  const m=db.fit
  const inverse=new Matrix3().set(m[0],m[1],m[2],m[4],m[5],m[6],m[8],m[9],m[10]).invert()
  const cache=new Map()
  function kernel(id,radius){
    const key=id+'/'+radius
    if(cache.has(key))return cache.get(key)
    const field=new Float32Array(HEAD),active=[]
    const x=anchor[3*id],y=anchor[3*id+1],z=anchor[3*id+2],scale=1e6/(radius*radius)
    for(let i=0;i<HEAD;i++){
      const q=3*i
      const d2=scale*((x-anchor[q])**2+(y-anchor[q+1])**2+(z-anchor[q+2])**2)
      if(d2>=1||db.mask[i]<=0)continue
      const d=Math.sqrt(d2)
      field[i]=(1-d)**4*(4*d+1)
      active.push(i)
    }
    if(cache.size>=192)cache.delete(cache.keys().next().value)
    const result={field,active:Uint16Array.from(active)}
    cache.set(key,result)
    return result
  }
  const displacement=new Float64Array(HEAD*3)
  return function apply(delta,layer){
    if(!layer?.points||layer.version!==1)return delta
    const strength=clamp(layer.strength??1,0,1)
    if(!strength)return delta
    const points=[]
    for(const [key,point] of Object.entries(layer.points)){
      const id=Number(key)
      if(!Number.isInteger(id)||String(id)!==key||id<0||id>=HEAD||db.mask[id]<.9||!Array.isArray(point))continue
      points.push({id,point,...kernel(id,clamp(point[3]??23,4,90))})
      if(points.length>=maxPoints)break
    }
    const n=points.length
    if(!n)return delta
    const a=points.map(({id,point})=>{
      const row=new Float64Array(n+3)
      for(let i=0;i<n;i++)row[i]=points[i].field[id]
      for(let k=0;k<3;k++)row[n+k]=clamp(point[k],-20,20)
      return row
    })
    if(!solve(a,n))return delta
    displacement.fill(0)
    for(let j=0;j<n;j++){
      const row=a[j],{field,active}=points[j]
      for(const i of active){
        const f=field[i]
        for(let k=0;k<3;k++)displacement[3*i+k]+=f*row[n+k]
      }
    }
    const v=new Vector3(),out=delta.slice()
    for(let i=0;i<HEAD;i++){
      const j=i*3
      if(!(displacement[j]||displacement[j+1]||displacement[j+2]))continue
      v.fromArray(displacement,j).clampLength(0,24)
      v.multiplyScalar(.1*strength/Math.max(.9,db.mask[i])).applyMatrix3(inverse)
      out[j+3*JOINTS]+=v.x
      out[j+3*JOINTS+1]+=v.y
      out[j+3*JOINTS+2]+=v.z
    }
    return out
  }
}

// The original blink closes the fitted base lids. Fade the extra opening
// around the mobile part of each lid during closure, leaving the outer
// corner, brow and cheek corrections in place. Never bake this into DNA.
export function lidClosure(db,anchor){
  const left=db.raw.indexOf('eyeBlinkL'),right=db.raw.indexOf('eyeBlinkR')
  const rows=[]
  for(let i=0;i<HEAD;i++){
    const j=3*i,x=anchor[j]*1000,y=anchor[j+1]*1000-1600,z=anchor[j+2]*1000
    const d=((Math.abs(x)-32)/19)**2+((y-8)/15)**2+((z-107)/15)**2
    if(d<1)rows.push([j+3*JOINTS,x>0?left:right,Math.min(1,(1-d)*1.65)])
  }
  return (delta,base,raw,socket)=>{
    if((delta===base&&!socket?.mobile)||!(raw[left]||raw[right]))return delta
    const out=delta.slice()
    // Remove lid lift along its whole arc, including the depth component.
    // Precision corrections have a separate, softer falloff.
    if(socket?.mobile)for(const [j,id] of socket.mobile){
      for(let k=j;k<j+3;k++)out[k]+=(socket.rest[k]-base[k])*raw[id]
    }
    if(delta!==base)for(const [j,id,w] of rows){
      const strength=raw[id]*w
      out[j+1]+=(base[j+1]-delta[j+1])*strength
    }
    return out
  }
}
