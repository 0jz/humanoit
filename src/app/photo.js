import {moods} from '../studio/rig-light.js'
import {preference} from './preferences.js'
import {Vector2} from 'three'

// Match the stage's elliptical CSS background when capturing transparent WebGL.
export function photo(ctx,max=Infinity,square=false,transparent=false){
  const {stage}=ctx
  stage.render({studioOnly:true})
  const image=stage.renderer.domElement,w=image.width,h=image.height
  const scale=Math.min(1,max/Math.max(w,h))
  const out=document.createElement('canvas')
  out.width=square?max:Math.round(w*scale)
  out.height=square?max:Math.round(h*scale)
  const g=out.getContext('2d')
  if(!transparent)paintBackground(ctx,g,out)
  if(square){
    const n=Math.min(w,h)
    g.drawImage(image,.5*(w-n),.5*(h-n),n,n,0,0,max,max)
  }else g.drawImage(image,0,0,out.width,out.height)
  return out
}
function paintBackground(ctx,g,out){
  const bg=moods[ctx.s.look.light].bg
  const [_,tx,ty]=bg.match(/at (\d+)% (\d+)%/)
  const cx=+tx*.01*out.width,cy=+ty*.01*out.height
  const rx=Math.SQRT2*Math.max(cx,out.width-cx),ry=Math.SQRT2*Math.max(cy,out.height-cy)
  g.save();g.scale(1,ry/rx)
  const blend=g.createRadialGradient(cx,cy*rx/ry,0,cx,cy*rx/ry,rx)
  for(const [i,[,hex,f]] of [...bg.matchAll(/(#[\da-f]+)(?: (\d+)%)?/gi)].entries())blend.addColorStop(f?Number(f)*.01:0,hex)
  g.fillStyle=blend;g.fillRect(0,0,out.width,out.height*rx/ry)
  g.restore()
}
export function thumbnail(ctx){
  try{return photo(ctx,240,true).toDataURL('image/jpeg',.88)}
  finally{if(ctx.dom?.references?.active)ctx.stage.render()}
}
export function capture(ctx,{size=preference('captureSize'),transparent=preference('transparentPNG')}={}){
  return new Promise((resolve,reject)=>{
    const {stage}=ctx,{renderer}=stage
    const before=renderer.getSize(new Vector2()),ratio=renderer.getPixelRatio()
    const res=[2048,3840,6144].includes(size)?Math.min(size,renderer.capabilities.maxTextureSize):0
    const f=res/Math.max(before.x,before.y)
    const floors=stage.floors||[stage.floor.floor],show=floors.map(floor=>floor.visible)
    try{
      if(transparent)for(const floor of floors)floor.visible=false
      if(res)renderer.setDrawingBufferSize(Math.max(1,Math.round(before.x*f)),Math.max(1,Math.round(before.y*f)),1)
      const canvas=photo(ctx,Infinity,false,transparent)
      canvas.toBlob(v=>v?resolve(v):reject(Error('PNG encoding failed')),'image/png')
    }finally{
      floors.forEach((floor,i)=>floor.visible=show[i])
      if(res)renderer.setDrawingBufferSize(before.x,before.y,ratio)
      stage.render()
    }
  })
}
