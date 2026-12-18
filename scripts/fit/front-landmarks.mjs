// Use the same canthus centers in every view. Keep the pupils independent
// of the registration so opposite gaze errors cannot cancel each other.
export function faceFrame(points,width,height){
  function mark(id){
    const p=points[id]
    if(!p?.confidence||!Number.isFinite(p.x)||!Number.isFinite(p.y))throw Error('Incomplete front landmarks')
    return [p.x*height+width/2,(.5-p.y)*height]
  }
  const mid=(a,b)=>a.map((v,i)=>(v+b[i])/2)
  const left=mid(mark(33),mark(133)),right=mid(mark(362),mark(263))
  const [x,y]=mid(left,right)
  const dx=right[0]-left[0],dy=right[1]-left[1],span=Math.hypot(dx,dy)
  if(dx<=0||span<20)throw Error('Use a larger, upright frontal crop')
  const scale=180/(span*span)
  const a=scale*dx,b=-scale*dy
  const matrix=[a,b,-b,a,256-a*x+b*y,200-b*x-a*y]
  function mapped(id){
    const [u,v]=mark(id)
    return [a*(u-x)-b*(v-y),b*(u-x)+a*(v-y)]
  }
  function eye(i,j,k){
    const [outer]=mapped(i),[inner]=mapped(j),[pupil]=mapped(k)
    if(Math.abs(inner-outer)<5)throw Error('Check visible eye openings')
    return (pupil-(outer+inner)/2)*Math.sign(inner-outer)
  }
  const measurements={
    leftInward:eye(33,133,468),rightInward:eye(263,362,473),
    leftOpening:mapped(145)[1]-mapped(159)[1],rightOpening:mapped(374)[1]-mapped(386)[1],
    noseBaseY:mapped(2)[1],mouthY:mid(mapped(13),mapped(14))[1],chinY:mapped(152)[1],
    mouthWidth:mapped(291)[0]-mapped(61)[0],lipOpening:mapped(14)[1]-mapped(13)[1]
  }
  return {matrix,measurements}
}

export async function compareFront(original,frames){
  const {detect}=await import('/src/app/auto-align/detect.js')
  const canvas=document.createElement('canvas'),g=canvas.getContext('2d')
  canvas.width=512*(1+frames.length);canvas.height=668
  g.fillStyle='#17191f';g.fillRect(0,0,canvas.width,canvas.height)
  const rows=[]
  for(const [i,{role,url}] of [{role:'Reference',url:original},...frames].entries()){
    const img=new Image()
    img.src=url
    await img.decode()
    const data=await detect(img,true)
    if(data.error)throw Error(role+' · '+data.error)
    const {matrix,measurements}=faceFrame(data.points,img.naturalWidth,img.naturalHeight)
    g.save()
    g.translate(i*512,0)
    g.beginPath();g.rect(0,0,512,630);g.clip()
    g.transform(...matrix);g.drawImage(img,0,0)
    g.restore()
    g.fillStyle='#fff';g.font='18px sans-serif';g.fillText(role,i*512+12,656)
    const delta=i?Object.fromEntries(Object.entries(measurements).map(([id,v])=>[id,v-rows[0].measurements[id]])):null
    rows.push({role,measurements,delta})
  }
  return {rows,png:canvas.toDataURL().split(',')[1]}
}
