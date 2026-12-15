import {sourceFootDetail,footFields} from '../extremities/foot-detail.js'
import {div,button,info,slider,section} from './ui.js'

const sides=ctx=>ctx.side==='both'?['left','right']:[ctx.side]
function apply(s,side,settings){
  if(settings){
    s.look.footDetail??={}
    s.look.footDetail[side]={...settings}
  }else if(s.look.footDetail){
    delete s.look.footDetail[side]
    if(!Object.keys(s.look.footDetail).length)delete s.look.footDetail
  }
}
export function resetFootSurface(ctx,s){
  for(const side of sides(ctx))apply(s,side,ctx.origin.state.look.footDetail?.[side])
}
export function copyFootSurface(s,from,to){
  apply(s,to,s.look.footDetail?.[from])
}
export function footDetailPanel(ctx){
  const active=sides(ctx)
  const get=(s,side,id)=>s.look.footDetail?.[side]?.[id]??sourceFootDetail[side][id]
  const toggle=enabled=>ctx.edit(s=>{
    for(const side of active)apply(s,side,enabled?sourceFootDetail[side]:null)
    if(enabled)s.look.shade='studio'
  },'commit',{panel:true})
  const box=div('stack',div('split',
    button('Detailed skin',()=>toggle(true),'','secondary'),
    button('Disable',()=>toggle(false),'','link')))
  const state=info('')
  box.append(state)
  ctx.watch(()=>{
    const on=active.filter(side=>ctx.s.look.footDetail?.[side])
    state.textContent=on.length?(active.length===on.length?'Active':'Active on '+on[0])+
      ' · Studio shading shows color and skin detail.':'Off · Apply the preset or adjust a slider to enable.'
  })
  const list=footFields.map(c=>slider(ctx,c,()=>get(ctx.s,active[0],c.id),(value,phase)=>ctx.edit(s=>{
    for(const side of active){
      if(!s.look.footDetail?.[side])apply(s,side,sourceFootDetail[side])
      s.look.footDetail[side][c.id]=value
    }
  },phase),{
    aria:'Foot surface '+c.label,
    saved:s=>active.map(side=>get(s,side,c.id)),
    restore:base=>ctx.edit(s=>{
      for(const side of active)if(s.look.footDetail?.[side])s.look.footDetail[side][c.id]=get(base,side,c.id)
    })
  }))
  return section(ctx,'Foot surface',[box,...list])
}
