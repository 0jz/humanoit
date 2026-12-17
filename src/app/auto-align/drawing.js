import {silhouette} from './silhouette.js'

// A light neutral turnaround sheet has much sharper outlines than the
// segmentation of a human pose detector. Flood from the paper border so
// white highlights inside an inked outline remain part of the figure.
export function drawingMask(rgba,w,h){
  const n=w*h,mask=new Uint8Array(n),queue=new Int32Array(n)
  let background=0
  for(let x=0;x<w;x++)background+=rgba[x*4+1]/w
  for(let i=0;i<n;i++){
    const r=rgba[4*i],g=rgba[4*i+1],b=rgba[4*i+2]
    if(rgba[4*i+3]>100&&(Math.max(r,g,b)-Math.min(r,g,b)>15||g<background-48))mask[i]=1
  }
  function fill(start,from,to){
    let count=0
    function visit(i){
      if(mask[i]===from){mask[i]=to;queue[count++]=i}
    }
    visit(start)
    for(let j=0;j<count;j++){
      const i=queue[j]
      if(i%w)visit(i-1)
      if(i%w<w-1)visit(i+1)
      visit(i-w);visit(i+w)
    }
    return count
  }
  for(let i=0;i<n;i++)if(i<w||i>=n-w||i%w===0||i%w===w-1)fill(i,0,2)
  for(let i=0;i<n;i++)mask[i]=+(mask[i]!==2)
  let size=0,start
  for(let i=0;i<n;i++)if(mask[i]===1){
    const count=fill(i,1,2)
    if(count>size){size=count;start=i}
  }
  if(!size||size<.01*n||size>.78*n)throw Error('Use a single full figure on plain light paper.')
  fill(start,2,1)
  const rows=Array.from({length:h},()=>[])
  let top=h,bottom=0
  for(let y=0;y<h;y++){
    for(let x=0;x<w;x++){
      if(mask[y*w+x]!==1)continue
      const left=x
      while(x+1<w&&mask[y*w+x+1]===1)x++
      rows[y].push([left,x+1])
      top=Math.min(top,y);bottom=y+1
      if(!left||x===w-1)throw Error('Leave space around the whole figure.')
    }
  }
  if(!top||bottom===h||bottom-top<h*.45)throw Error('Include the crown and soles with a small margin.')
  return {w,h,rows,top,bottom,ratio:w/h,inside(x,y){
    const i=Math.floor(w/2+x*h),j=Math.floor((.5-y)*h)
    return i>=0&&i<w&&j>=0&&j<h?mask[j*w+i]===1:null
  }}
}

export async function readDrawing(pair){
  const image=pair.layer.querySelector('img')
  if(!image.src)throw Error(pair.angle+' is still loading.')
  await image.decode()
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,1280/Math.max(image.naturalWidth,image.naturalHeight))
  const w=canvas.width=Math.round(image.naturalWidth*scale)
  const h=canvas.height=Math.round(image.naturalHeight*scale)
  const g=canvas.getContext('2d')
  g.fillStyle='white';g.fillRect(0,0,w,h)
  if(pair.item().flip)g.setTransform(-1,0,0,1,w,0)
  g.drawImage(image,0,0,w,h)
  return drawingMask(g.getImageData(0,0,w,h).data,w,h)
}

export function drawingView(body,pair,mask,stature,offset,inspect=false){
  const {angle,key}=pair,{w,h,rows,top,bottom}=mask
  const side=angle==='Side',item=pair.item()
  const c=item.camera
  if(c&&(!c.ortho||c.pitch||c.yaw||c.roll||c.size!==100||c.x||c.y))
    throw Error('Use the default orthographic camera for Anime fitting.')
  const width=bottom-top,scale=stature/width
  const row=t=>rows[Math.floor(bottom-width*t)]
  const centers=[]
  for(let i=0;i<24;i++){
    const runs=row(.48+i*.007)
    const central=runs[Math.floor(runs.length/2)]
    if(runs.length%2)centers.push((central[0]+central[1])/2)
  }
  if(!centers.length)throw Error('Cannot locate the torso in '+angle+'.')
  const center=centers.sort((a,b)=>a-b)[centers.length>>1]
  const project=(p,i)=>({x:side?-p[3*i+2]-offset.z:(angle==='Back'?-1:1)*(p[3*i]+offset.x),y:p[3*i+1]+offset.y})
  const origin=project([0,0,0],0)
  // Respect an already registered drawing. Otherwise remove paper margins
  // once, before measuring either the original or any fitted candidate.
  const unit=item.height/h
  const aligned=Math.abs(item.y+(h-bottom)*unit-origin.y)<.02&&
    Math.abs(item.y+(h-top)*unit-origin.y-stature)<.02
  const placement=inspect||aligned?{x:item.x,y:item.y,height:item.height}:
    {height:h*scale,x:origin.x+(w/2-center)*scale,y:origin.y+(bottom-h)*scale}
  function projected(m){
    const a=new Float32Array(2*m.positions.length/3)
    for(let i=0;i<a.length/2;i++){
      const p=project(m.positions,i)
      a[2*i]=p.x;a[2*i+1]=p.y
    }
    return a
  }
  const overlap=silhouette(mask,body.triangles)
  if(!overlap)throw Error('The drawing is too small to fit.')
  return {angle,key,side,marks:[],spans:[],rejected:[],sample(){},placement,
    cuts(t){
      const y=Math.floor(h*(1-(origin.y+t*stature-placement.y)/placement.height))
      return (rows[y]??[]).map(run=>run.map(x=>placement.x-origin.x+(x-w/2)*placement.height/h))
    },
    score:m=>overlap(projected(m),placement),
    pointFor:()=>project,frameFor:m=>({placement,xy:projected(m),point:project,inside:mask.inside})}
}
