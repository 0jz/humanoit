import * as T from 'three'
import {N,style} from './curves.js'
import {scissors} from './scissors.js'
import {fiberKey} from './trim.js'

// The nearest hair varies across a brush, especially at a silhouette. Keep
// the front layer per two screen pixels for the duration of a stroke. Include
// other sections in the depth test even when they can't be cut.
function hairLayer({points:p,w,h,perspective}){
  const width=Math.ceil(w/2),front=new Float32Array(width*Math.ceil(h/2)).fill(Infinity)
  const segment=new Uint32Array(front.length)
  const slot=(x,y)=>Math.floor(y/2)*width+Math.floor(x/2)
  for(let i=3;i<p.length;i+=3){
    if(!(i/3%N))continue
    const ax=p[i-3],ay=p[i-2],bx=p[i],by=p[i+1],z0=p[i-1],z1=p[i+2]
    if(ax<0&&bx<0||ay<0&&by<0||ax>=w&&bx>=w||ay>=h&&by>=h||perspective&&(z0<=0||z1<=0))continue
    const dx=bx-ax,dy=by-ay
    const n=Math.ceil(Math.min(Math.max(w,h),Math.max(1,Math.abs(dx),Math.abs(dy))))
    for(let k=0;k<=n;k++){
      const t=k/n,x=ax+dx*t,y=ay+dy*t
      if(x<0||y<0||x>=w||y>=h)continue
      const index=slot(x,y),z=perspective?z0*z1/((1-t)*z1+t*z0):z0+t*(z1-z0)
      if(z<front[index]){front[index]=z;segment[index]=i}
    }
  }
  // A segment pointing into the screen must not occlude its own entry.
  return (x,y,i)=>{
    const index=slot(x,y)
    return segment[index]===i?Infinity:front[index]
  }
}

// First intersection from root to tip with the circular end of the stroke.
function disk(x,y,dx,dy,r){
  const c=x*x+y*y-r*r
  if(c<=0)return 0
  const b=x*dx+y*dy,d=b*b-c*(dx*dx+dy*dy)
  return b>=0||d<0?Infinity:c/(Math.sqrt(d)-b)
}

// In coordinates along and across the cursor path, the swept brush consists
// of two disks and a strip. Intersect the fiber with all three so a fast
// drag works between pointer events, including when both events miss hair.
function entry(x,y,dx,dy,r,length){
  const first=disk(x,y,dx,dy,r)
  if(!length||!first)return first
  if(x>=0&&x<=length&&Math.abs(y)<=r)return 0
  const t=(Math.sign(y)*r-y)/dy,along=x+t*dx
  const side=t>=0&&along>=0&&along<=length?t:Infinity
  return Math.min(first,side,disk(x-length,y,dx,dy,r))
}

export function cutSweep(projection,start,radius,zone=0,reach=.03){
  const {points:p,perspective,depth,fibers,base,zones,w,h}=projection
  const {times,ids}=fibers,front=hairLayer(projection),hits=new Map()
  let last
  return end=>{
    const from=last??start
    if(last&&last.x===end.x&&last.y===end.y)return hits
    last=end
    const dx=end.x-from.x,dy=end.y-from.y,length=Math.hypot(dx,dy)
    const cos=length?dx/length:1,sin=length?dy/length:0
    const left=Math.min(from.x,end.x)-radius,right=Math.max(from.x,end.x)+radius
    const top=Math.min(from.y,end.y)-radius,bottom=Math.max(from.y,end.y)+radius
    for(let id=0;id<ids.length;id++){
      if(zone&&zones[ids[id]]!==zone)continue
      const key=fiberKey(base,ids.length,id),offset=id*N
      const limit=hits.get(key)?.t??times?.[offset+N-1]??N-1
      for(let j=1;j<N;j++){
        const k=offset+j,i=k*3,a=times?.[k-1]??j-1
        if(a>=limit-.0001)break
        const ax=p[i-3],ay=p[i-2],bx=p[i],by=p[i+1],z0=p[i-1],z1=p[i+2]
        if(ax<left&&bx<left||ax>right&&bx>right||ay<top&&by<top||ay>bottom&&by>bottom||perspective&&(z0<=0||z1<=0))continue
        const sx=bx-ax,sy=by-ay,x=ax-from.x,y=ay-from.y
        const u=x*cos+y*sin,v=y*cos-x*sin,du=sx*cos+sy*sin,dv=sy*cos-sx*sin
        const first=entry(u,v,du,dv,radius,length)
        if(first>1)continue
        // If the entry is hidden, follow the segment until it emerges or
        // leaves the circle. Convert screen distance to the original sample
        // time, including on a previously shortened follower.
        const step=1/Math.min(Math.max(w,h),Math.max(1,Math.abs(sx),Math.abs(sy)))
        for(let q=first;q<=1;q+=step){
          const along=u+q*du
          if(q>first&&Math.max(-along,along-length,0)**2+(v+q*dv)**2>radius*radius)break
          const px=ax+q*sx,py=ay+q*sy
          const f=perspective?q*z0/((1-q)*z1+q*z0):q,z=z0+f*(z1-z0)
          if(z>depth(px,py)+.0005||z>front(px,py,i)+reach)continue
          // Keep the root even when the circle encloses the whole strand.
          const t=Math.max(.001,a+f*((times?.[k]??j)-a))
          if(t<limit-.0001)hits.set(key,{t,x:px,y:py})
          break
        }
        if(hits.get(key)?.t<limit)break
      }
    }
    return hits
  }
}

export function brush(ctx,ui){
  const stage=ctx.stage,studio=stage.figure.studio,canvas=stage.renderer.domElement
  const ring=document.createElement('div')
  ring.className='groom-cursor';ring.hidden=true;document.body.append(ring)
  const abort=new AbortController(),listen=(event,f)=>canvas.addEventListener(event,f,{capture:true,signal:abort.signal})
  const cutting=ui.tool==='Cut'
  const cursor=e=>{
    if(ui.tool==='Orbit'||!studio.root.visible||e.altKey){ring.hidden=true;return}
    const size=2*(cutting?ui.cutSize:ui.size)+'px'
    ring.hidden=false
    Object.assign(ring.style,{left:e.clientX+'px',top:e.clientY+'px',width:size,height:size})
  }
  listen('pointermove',cursor)
  listen('pointerleave',()=>{ring.hidden=true})
  if(cutting){
    const cancel=scissors(ctx,ui,(e,projection,start)=>{
      cursor(e)
      return cutSweep(projection,start,ui.cutSize,ui.zone,ui.cutDepth*.001)
    })
    return ()=>{cancel();abort.abort();ring.remove()}
  }
  let first,last,prevOrbit
  const locate=e=>{
    const r=canvas.getBoundingClientRect()
    return {x:e.clientX-r.left,y:e.clientY-r.top,w:r.width,h:r.height}
  }
  function pick(e){
    const {x,y,w,h}=locate(e),a=studio.styled.out
    const camera=stage.camera
    studio.root.updateWorldMatrix(true,false)
    const vp=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(studio.root.matrixWorld)
    const p=new T.Vector3(),hit=new Map()
    let closest=Infinity
    for(let k=0;k<a.length;k+=3){
      const id=Math.floor(k/(N*3))
      if(ui.zone&&studio.styled.zones[id]!==ui.zone)continue
      p.fromArray(a,k).applyMatrix4(vp)
      const d=Math.hypot((p.x+1)*w*.5-x,(1-p.y)*h*.5-y)
      if(d>=ui.size)continue
      const z=new T.Vector3().fromArray(a,k).applyMatrix4(studio.root.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
      closest=Math.min(closest,-z.z)
      if(!hit.has(id)||hit.get(id).d>d)hit.set(id,{d,depth:-z.z,j:(k/3)%N})
    }
    const hits=[]
    let t=0
    for(const [id,v] of hit)if(v.depth-closest<.046){
      hits.push([id,Math.round(1000*(1-v.d/ui.size)**.7*ui.strength/100)/1000])
      t+=v.j/(N-1)
    }
    if(!hits.length)return
    return {x,y,w,h,hits,t:t/hits.length,depth:closest}
  }
  listen('pointerdown',e=>{
    if(studio.source?.visible||ui.tool==='Orbit'||e.button!==0||e.altKey||!studio.root.visible||first)return
    first=pick(e)
    if(!first)return
    studio.stop()
    if(ui.tool!=='Tint'&&ui.tool!=='Untint')studio.brush(true)
    prevOrbit=stage.orbit.enabled;stage.orbit.enabled=false
    e.stopImmediatePropagation();canvas.setPointerCapture(e.pointerId)
    last=locate(e)
  })
  listen('pointermove',e=>{
    if(ui.tool==='Orbit'||!studio.root.visible)return
    if(!first)return
    last=locate(e)
    e.stopImmediatePropagation()
    if(ui.tool==='Tint'||ui.tool==='Untint')return
    // Preview guide displacement while dragging. Rebuild all fibers once on release.
    const s=ctx.s.look.groom,view=studio.view
    const next=style(studio.base,{...s,edits:[...s.edits,stroke()]},studio.base.prev)
    const initial=style(studio.base,s,studio.base.prev)
    const a=view.motion.image.data
    for(let i=0,j=0;i<next.out.length;i+=3,j+=4){
      for(let d=0;d<3;d++){a[j+d]=next.out[i+d]-initial.out[i+d];next.out[i+d]=studio.styled.out[i+d]+a[j+d]}
    }
    view.motion.needsUpdate=true
    if(view.guides.visible)view.paint(next.out)
    stage.render()
  })
  function release(){
    if(first){stage.orbit.enabled=prevOrbit;studio.stop();studio.brush(false);stage.render()}
    first=null;ring.hidden=true
  }
  function stroke(){
    const {hits,t,x,y,h,depth}=first
    if(ui.tool==='Tint'||ui.tool==='Untint')return {op:ui.tool,hits,t,delta:[0,0,0]}
    const scale=2*(stage.camera.isOrthographicCamera?stage.orbit.getDistance():depth)*Math.tan(stage.camera.fov*Math.PI/360)/h
    const delta=new T.Vector3(last.x-x,y-last.y,0).multiplyScalar(scale).applyQuaternion(stage.camera.quaternion)
    delta.applyQuaternion(studio.root.getWorldQuaternion(new T.Quaternion()).invert()).clampLength(0,.18)
    return {op:ui.tool,hits,t,delta:delta.toArray()}
  }
  listen('pointerup',e=>{
    if(!first)return
    e.stopImmediatePropagation()
    const edit=stroke()
    release()
    ctx.edit(s=>s.look.groom.edits.push(edit),'commit',{panel:ui.tool==='Tint'||ui.tool==='Untint'})
  })
  listen('pointercancel',release);listen('lostpointercapture',release)
  return ()=>{release();abort.abort();ring.remove()}
}
