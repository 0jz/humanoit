import {smooth} from '../portrait/surface.js'
import {guides,N,stride} from './curves.js'
import {groupFibers} from './flow.js'
import {earColliders,scalpOrigin} from './scalp-field.js'

const follicles=32768,count=20000
const {atan2,sqrt,min,max,floor}=Math

// SHF1 is a little-endian transfer format. Check the entire source, including
// rows and knots that will not survive the editor's curve budget.
function readStrands(buffer){
  const view=ArrayBuffer.isView(buffer)?new DataView(buffer.buffer,buffer.byteOffset,buffer.byteLength):
    buffer instanceof ArrayBuffer?new DataView(buffer):null
  if(!view||view.byteLength<16||view.getUint32(12,true)!==0x31464853)throw Error('Invalid SAFE-Hair file.')
  const n=view.getUint32(0,true),t=view.getUint32(4,true),rgb=view.getUint32(8,true)
  if(n<guides||n>follicles||t<2||t>64||rgb>0xffffff||view.byteLength!==16+4*n*(1+3*t))
    throw Error('Invalid SAFE-Hair strand data.')
  const ids=new Uint32Array(n),seen=new Uint8Array(follicles)
  const coord=i=>view.getFloat32(16+4*(n+i),true)
  for(let i=0;i<n;i++){
    const id=ids[i]=view.getUint32(16+4*i,true)
    if(id>=follicles||seen[id])throw Error('Invalid SAFE-Hair follicle IDs.')
    seen[id]=1
    const start=i*t*3
    let moved=false
    for(let j=0;j<t*3;j++){
      const x=coord(start+j)
      if(!Number.isFinite(x)||Math.abs(x)>5000)throw Error('Invalid SAFE-Hair coordinates.')
      if(!moved&&x!==coord(start+j%3))moved=true
    }
    if(!moved)throw Error('Empty SAFE-Hair strand.')
  }
  return {n,t,ids,coord,color:'#'+rgb.toString(16).padStart(6,'0')}
}

// Both templates are +Y up, +Z forward. Fit only scale and translation in
// millimetres. The robust radial residual limits the leverage of a few
// roots at the ears. Use an evenly spaced subset for the repeated search.
function register({n,t,coord},radius){
  const size=min(2048,n),roots=new Float32Array(3*size)
  for(let i=0;i<size;i++)for(let d=0;d<3;d++)roots[i*3+d]=coord(floor(i*n/size)*3*t+d)
  function loss([sx,sy,sz,tx,ty,tz]){
    let sum=0
    for(let i=0;i<roots.length;i+=3){
      const x=roots[i]*sx+tx,y=roots[i+1]*sy+ty,z=roots[i+2]*sz+tz
      const r2=x*x+z*z
      const error=sqrt(r2+y*y)-radius(atan2(x,z),atan2(y,sqrt(r2)))
      sum+=sqrt(error*error+4)
    }
    return sum
  }
  const lo=[.7,.7,.7,-10,-80,-20],hi=[1.15,1.15,1.15,10,10,50]
  // Start with a uniform change of head size, estimated at the median root.
  // Scaling about the crown keeps a Y adjustment from translating the cap.
  const initial=[.85,.85,.85,0,-35,20],ratios=new Float64Array(size)
  let crown=-Infinity
  for(let i=0;i<roots.length;i+=3){
    const x=roots[i]*initial[0],y=roots[i+1]*initial[1]+initial[4],z=roots[i+2]*initial[2]+initial[5]
    ratios[i/3]=radius(atan2(x,z),atan2(y,Math.hypot(x,z)))/Math.hypot(x,y,z)
    crown=max(crown,roots[i+1])
  }
  const factor=max(lo[0]/initial[0],min(hi[0]/initial[0],ratios.sort()[size>>1]))
  let fit=initial.map(x=>x*factor),best=loss(fit)
  for(const step of [10,5,2,1,.5,.25,.125]){
    for(let pass=0;pass<30;pass++){
      const before=best
      for(let j=0;j<6;j++)for(const sign of [-1,1]){
        const next=fit.slice()
        next[j]+=sign*step*(j<3?.01:1)
        if(j===1)next[4]-=(next[1]-fit[1])*crown
        if(next[j]<lo[j]||next[j]>hi[j]||next[4]<lo[4]||next[4]>hi[4])continue
        const score=loss(next)
        if(score<best){best=score;fit=next}
      }
      if(best===before)break
    }
  }
  return fit
}

// Test the chord between consecutive stations as well as the roots. Prefer
// other real strands to pushing a lock out through the opposite side of an ear.
function crossesEar(paths,start){
  // Leave a millimetre for the final snap from the radius field to the skin.
  for(const [ex,ey,ez,a,b,c] of earColliders){
    const rx=a+.001,ry=b+.001,rz=c+.001
    for(let k=start+3;k<start+stride;k+=3){
      if(min(paths[k-2],paths[k+1])>ey+ry||max(paths[k-2],paths[k+1])<ey-ry)continue
      const x=(paths[k-3]-ex)/rx,y=(paths[k-2]-ey)/ry,z=(paths[k-1]-ez)/rz
      const u=(paths[k]-paths[k-3])/rx,v=(paths[k+1]-paths[k-2])/ry,w=(paths[k+2]-paths[k-1])/rz
      const t=max(0,min(1,-(x*u+y*v+z*w)/(u*u+v*v+w*w||1)))
      if((x+t*u)**2+(y+t*v)**2+(z+t*w)**2<=1)return true
    }
  }
  return false
}

export function fitSafeHair(buffer,scalpRadius){
  const source=readStrands(buffer)
  if(typeof scalpRadius!=='function')throw Error('A scalp is required to fit SAFE-Hair.')
  const {n,t,ids,coord,color}=source
  const fit=register(source,scalpRadius)
  const origin=scalpOrigin.map((v,d)=>v*1000+fit[3+d])
  const mapping={scaleY:fit[1],originY:origin[1]}
  const paths=new Float32Array(n*stride),rows=[]
  const fade=Float64Array.from({length:N},(_,j)=>1-smooth(0,.29,j/(N-1)))
  for(let i=0;i<n;i++){
    const start=i*t*3
    const x=coord(start)*fit[0]+fit[3],y=coord(start+1)*fit[1]+fit[4],z=coord(start+2)*fit[2]+fit[5]
    const radius=scalpRadius(atan2(x,z),atan2(y,Math.hypot(x,z)))
    const snap=radius/Math.hypot(x,y,z)-1
    if(!Number.isFinite(snap)||!(radius>0))throw Error('Unable to fit SAFE-Hair to the scalp.')
    const offset=[x*snap,y*snap,z*snap]
    // Preserve the common root-to-tip parameter for editing and motion.
    // The studio binds these radial roots to the exact skin triangles.
    for(let j=0;j<N;j++){
      const f=j*(t-1)/(N-1),a=min(t-2,floor(f)),w=f-a
      for(let d=0;d<3;d++){
        const k=start+a*3+d,p=coord(k)*(1-w)+coord(k+3)*w
        const value=(origin[d]+p*fit[d]+offset[d]*fade[j])*.001
        if(Math.abs(value)>5)throw Error('Invalid fitted SAFE-Hair coordinates.')
        paths[i*stride+j*3+d]=value
      }
    }
    // Never drop below one distinct source follicle per editing guide.
    if(rows.length+n-i<=guides||!crossesEar(paths,i*stride))rows.push(i)
  }
  // Keep the native editable density for sparse cuts too. Repeated rows
  // retain the same source ID and coordinates, without synthesized jitter.
  const fibers=new Float32Array(count*stride),follicleIds=new Uint32Array(count)
  for(let i=0;i<count;i++){
    const row=rows[floor(i*rows.length/count)]
    follicleIds[i]=ids[row]
    fibers.set(paths.subarray(row*stride,(row+1)*stride),i*stride)
  }
  return {data:{strandOnly:true,...groupFibers(fibers),follicleIds},color,mapping}
}
