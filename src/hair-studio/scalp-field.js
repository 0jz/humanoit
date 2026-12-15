export const earColliders=[[-.079,1.588,.002,.016,.035,.022],[.079,1.588,.002,.016,.035,.022]]

// Outside radius of the fitted skin in portrait coordinates. A small polar
// texture lets every follower check the skin after its guide displacement.
// Rasterize triangles, not just the roots, to cover the sparse crown.
const w=160,h=96,turn=2*Math.PI
export const scalpOrigin=[0,1.61,.01]
const unit=.2/255
export function scalpField(body,head){
  const p=head?.anchor??body.anchor,t=body.triangles
  const coordinates=new Float32Array(Math.min(p.length,24049*3))
  for(let i=0;i<coordinates.length;i+=3){
    const x=p[i],y=p[i+1]-scalpOrigin[1],z=p[i+2]-scalpOrigin[2]
    coordinates[i]=w*(.5+Math.atan2(x,z)/turn)-.5
    coordinates[i+1]=h*(.5+Math.atan2(y,Math.hypot(x,z))/Math.PI)-.5
    coordinates[i+2]=Math.hypot(x,y,z)
  }
  const data=new Uint8Array(w*h),v=coordinates
  for(let i=0;i<t.length;i+=3){
    const a=t[i]*3,b=t[i+1]*3,c=t[i+2]*3
    if(Math.max(a,b,c)>=v.length||Math.max(p[a+1],p[b+1],p[c+1])<1.47)continue
    const x=v[a],y=v[a+1],dy=v[b+1]-y,ey=v[c+1]-y
    let dx=v[b]-x,ex=v[c]-x
    dx-=Math.round(dx/w)*w;ex-=Math.round(ex/w)*w
    const det=dx*ey-ex*dy
    if(Math.abs(det)<1e-8)continue
    for(let j=Math.max(0,Math.ceil(y+Math.min(0,dy,ey)));j<=Math.min(h-1,y+Math.max(0,dy,ey));j++){
      for(let k=Math.ceil(x+Math.min(0,dx,ex));k<=x+Math.max(0,dx,ex);k++){
        const u=((k-x)*ey-(j-y)*ex)/det,q=(dx*(j-y)-dy*(k-x))/det
        if(u<0||q<0||u+q>1)continue
        const r=(1-u-q)*v[a+2]+u*v[b+2]+q*v[c+2]
        const id=j*w+(k+w)%w
        data[id]=Math.max(data[id],Math.min(255,Math.ceil(r/unit)))
      }
    }
  }
  // Cap the pole where longitude is undefined. Leave the neck opening
  // alone, as the moving neck and shoulder contacts handle it.
  let crown=0
  for(let i=0;i<v.length;i+=3)crown=Math.max(crown,p[i+1]-scalpOrigin[1])
  const cap=Math.min(255,Math.ceil(crown/unit))
  for(let j=h-1;j>=h-5;j--)for(let i=j*w;i<(j+1)*w;i++)if(!data[i])data[i]=cap
  // Bridge narrow concavities around the ear rim. An edge between two
  // clear vertices can otherwise pass through the intervening ridge.
  const samples=data.slice()
  for(let j=1;j<h-1;j++)for(let i=0;i<w;i++){
    const k=j*w+i
    if(!samples[k])continue
    const azimuth=Math.abs(turn*((i+.5)/w-.5))
    const rim=Math.hypot((azimuth-Math.PI*.5)/.43,((j+.5)/h-.47)*5.5)
    const extra=Math.round(5*Math.max(0,1-rim*rim)**2)
    const spread=rim<1?3:1
    for(let dy=-spread;dy<=spread;dy++)for(let dx=-spread;dx<=spread;dx++){
      const near=samples[(j+dy)*w+(i+w+dx)%w]
      const falloff=Math.max(Math.abs(dx),Math.abs(dy))
      if(near>data[k]+falloff)data[k]=near-falloff
    }
    data[k]=Math.min(255,data[k]+extra)
  }
  return fromScalp(data)
}

export function fromScalp(data){
  if(data.length!==w*h)throw Error('Invalid fitted scalp dimensions')
  function project(points,k,margin=.002){
    const x=points[k],y=points[k+1]-scalpOrigin[1],z=points[k+2]-scalpOrigin[2]
    const r2=x*x+y*y+z*z
    if(y<-.135||r2>.04||r2<1e-12)return
    const u=w*(.5+Math.atan2(x,z)/turn)-.5
    const q=Math.min(h-1,Math.max(0,h*(.5+Math.atan2(y,Math.hypot(x,z))/Math.PI)-.5))
    const a=(Math.floor(u)+w)%w,b=(a+1)%w,m=Math.floor(q)*w,n=Math.min(m+w,(h-1)*w)
    const s=u-Math.floor(u),f=q-Math.floor(q)
    const radius=((data[m+a]*(1-s)+data[m+b]*s)*(1-f)+(data[n+a]*(1-s)+data[n+b]*s)*f)*unit+margin
    if(r2>=radius*radius)return
    const scale=radius/Math.sqrt(r2)
    points[k]=x*scale;points[k+1]=y*scale+scalpOrigin[1];points[k+2]=z*scale+scalpOrigin[2]
  }
  return {data,w,h,project}
}
