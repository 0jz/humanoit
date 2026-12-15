import {preference} from '../app/preferences.js'
import {researchHair} from './export-terms.js'
import {listHairstyles,saveHairstyle,removeHairstyle,saveAsset,listRecentHairstyles,removeRecentHairstyle,saveRecentHairstyle} from '../app/storage.js'
import {attr,h,div,span,info,button,tool,titleRow,pressed,icon} from '../app/ui.js'
import {decodeAsset} from './import.js'
import {settings,validateGroom} from './curves.js'
import {installedGrooms} from './epic-grooms.js'
import {hairThumbnail} from './mannequin.js'

export async function readHairFile(file){
  const {readStyle}=await import('./bake.js')
  const {groom,color,asset}=readStyle(await file.arrayBuffer())
  if(asset&&!decodeAsset(asset).src)throw Error('The wig has no solved strands.')
  const item=asset?await saveAsset(asset,file.name):null
  return {groom,color,item,name:file.name.replace(/\.hair$/i,'')}
}

// Capture the finished preview while its strand mesh is still mounted.
// Color changes update that same row. A refit gets its own row on completion.
export function rememberPreview(ctx,draft){
  const {renderer,figure}=ctx.stage
  const thumb=hairThumbnail(renderer,figure.studio,draft.color)
  return saveRecentHairstyle(ctx.s.hairHistoryId,{...draft,thumb})
}

// Restoring attachments through setup keeps undo/redo, the fitted source
// mesh and the current project's other assets in sync.
export function applyStyle(ctx,entry){
  return ctx.task('Applying hairstyle…',async()=>{
    const {groom,color,item,name,id,recentId}=entry
    validateGroom(groom,!!item)
    const next=ctx.snapshot()
    Object.assign(next.look,{hair:'studio',groom:{...structuredClone(groom),title:name,libraryId:id||'',recentId:id?'':recentId||''},
      hairColor:color,showHair:true,head:'none',shade:'studio'})
    if(item)next.attachments.groom=item
    else delete next.attachments.groom
    await ctx.replace(next,{fit:false,id:ctx.saveId})
    ctx.focus('head')
  })
}

export function saveRow(ctx,entry,done){
  const name=attr(h('input','hair-name'),{'aria-label':'Hairstyle name',maxlength:64,placeholder:'Name this hairstyle'})
  name.value=entry.name||''
  const save=button('Save to library',async()=>{
    if(!name.value.trim()){name.focus();return}
    save.disabled=true
    try{
      const {renderer,figure}=ctx.stage
      const item=entry.item
      const color=entry.color
      const thumb=entry.thumb||hairThumbnail(renderer,figure.studio,color)
      const row=await saveHairstyle({name:name.value,thumb,groom:structuredClone(entry.groom),color,item})
      if(save.isConnected)done(row)
      ctx.notify('Saved '+row.name+' to the hair library')
    }catch(e){ctx.error(e)}
    finally{save.disabled=false}
  },'Save','primary')
  name.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();save.click()}}
  const box=div('groom-row hair-save',name,save)
  if(!entry.thumb)ctx.watch(()=>{box.hidden=!ctx.stage.figure.studio.root.visible})
  return box
}

export function libraryPanel(ctx,{open,generate,edit,remove,forget}){
  const state=ctx.s,{look,attachments}=state,groom=look.groom
  const area=div('stack'),grid=div('hair-library')
  const hideResearch=preference('hideResearchHair')
  const allowed=entry=>!hideResearch||!researchHair(entry.groom)
  const active=look.hair==='studio'&&groom&&!groom.pending
  if(look.hair!=='none'){
    const current=active?(groom.title||attachments.groom?.name||'Current hairstyle'):'Current hairstyle'
    const actions=div('groom-row')
    if(active)actions.append(button('Edit hairstyle',edit,'Scissors','secondary'))
    actions.append(button('Remove hair',remove,'X','secondary'))
    area.append(titleRow(current),actions)
    if(active&&researchHair(groom,ctx.stage.figure.studio.asset))
      area.append(info('SAFE-Hair · Internal noncommercial research only.'))
    if(active){
      const save=button('Save to library',()=>{
        const editor=saveRow(ctx,{groom,item:attachments.groom,get color(){return look.hairColor}},row=>{
          ctx.edit(st=>Object.assign(st.look.groom,{title:row.name,libraryId:row.id}),'commit',{panel:true,scene:false})
        })
        save.replaceWith(editor)
        const input=editor.querySelector('input')
        input.value=current==='Current hairstyle'?'':current
        input.select()
      },'Save','secondary fill')
      ctx.watch(()=>{save.disabled=!ctx.stage.figure.studio.root.visible})
      area.append(save)
    }
  }
  const recentGrid=div('hair-library hair-recent')
  const recent=div('stack',titleRow('Recent',span('hint','This project')),recentGrid)
  recent.hidden=true
  function promote(entry){
    const {main,close}=ctx.modal('Add to library')
    const editor=saveRow(ctx,entry,row=>{
      close()
      if(grid.isConnected)grid.prepend(card(row))
    })
    main.append(info('Name this copy to use it across projects. The original stays in Recent.'),editor)
    editor.querySelector('input').select()
  }
  function recentOptions(box,entry){
    const options=tool('Ellipsis','Manage '+entry.name,()=>ctx.showMenu(options,[
      ['Add to library','Library',()=>promote(entry)],
      ['Remove from project','Trash2',async()=>{
        if(!window.confirm('Remove “'+entry.name+'” from Recent? This keeps the current hairstyle and any library copies.'))return
        try{
          await removeRecentHairstyle(state.hairHistoryId,entry.recentId)
          forget(entry.recentId)
          box.remove()
          recent.hidden=!recentGrid.childElementCount
        }catch(e){ctx.error(e)}
      },'','danger']
    ]),'hair-options')
    options.setAttribute('aria-haspopup','menu')
    box.append(options)
    box.oncontextmenu=e=>{e.preventDefault();options.click()}
  }
  function card(entry){
    const {id,name,thumb}=entry
    const image=attr(h('img'),{alt:''})
    // Locally compiled grooms can ship without a machine-specific preview.
    if(entry.builtIn)image.onerror=()=>image.replaceWith(div('hair-preview',icon('Scissors',22)))
    image.src=thumb
    const selected=active&&(entry.recentId?!groom.libraryId&&groom.recentId===entry.recentId:groom.libraryId===id)
    const pick=pressed(attr(h('button','hair-card',image,span('',researchHair(entry.groom)?'Research only · '+name:name)),{'aria-label':'Apply '+name,title:'Apply '+name}),selected)
    pick.onclick=()=>applyStyle(ctx,entry)
    const box=div('hair-tile',pick)
    if(entry.recentId)recentOptions(box,entry)
    else if(!entry.builtIn){
      box.append(tool('Trash2','Delete '+name+' from library',async()=>{
        if(!window.confirm('Remove “'+name+'” from the hair library? Saved projects will keep their copies.'))return
        try{await removeHairstyle(id);box.remove()}catch(e){ctx.error(e)}
      },'hair-trash'))
    }
    return box
  }
  const add=button('Generate new',generate,'Plus','hair-new')
  grid.append(add)
  installedGrooms().then(rows=>{
    if(!grid.isConnected)return
    for(const {cut,name,color,id,thumb} of rows)
      grid.insertBefore(card({id,name,color,thumb,groom:settings(cut),builtIn:true}),add)
  }).catch(e=>ctx.error(e))
  listHairstyles().then(rows=>{
    if(grid.isConnected)grid.prepend(...rows.filter(allowed).map(card))
  }).catch(e=>ctx.error(e))
  listRecentHairstyles(state.hairHistoryId).then(rows=>{
    if(!recent.isConnected||!rows.length)return
    recentGrid.append(...rows.filter(allowed).map(card))
    recent.hidden=!recentGrid.childElementCount
  }).catch(e=>ctx.error(e))
  area.append(recent,titleRow('Hairstyles',open),grid,info('Saved hairstyles are available to all projects in this browser.'))
  return area
}
