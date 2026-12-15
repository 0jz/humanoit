import {starter} from '../content/starter.js'
import {applyFeet,captureFeet,sameFeet} from '../extremities/foot-presets.js'
import {deleteFeet,listFeet,renameFeet,saveFeet} from '../platform/foot-library.js'
import {footThumbnail} from './foot-thumbnail.js'
import {attr,button,div,h,icon,info,pressed,span,titleRow,toggle,tool} from './ui.js'
import './foot-library.css'

export function footLibrary(ctx){
  const side=ctx.side
  const target=side==='both'?'both feet':side+' foot'
  const pose=()=>({pose:ctx.footPoseIncluded!==false})
  const builtIn=[],custom=[]
  const grid=div('foot-library-grid')
  const own=div('foot-library-grid foot-library-custom')
  const search=attr(h('input'),{type:'search',placeholder:'Find a preset','aria-label':'Find saved foot preset'})
  const count=span('foot-library-count')
  const empty=info('No presets match this name.')
  const saved=div('stack',div('split',count,search),own,empty)
  saved.hidden=true
  const problem=attr(info(''),{role:'alert'})
  const retry=button('Retry',()=>reload(),'RefreshCw','link')
  const error=div('split',problem,retry)
  error.hidden=true
  function refresh(){
    if(ctx.pending)return
    for(const {item,pick} of [...builtIn,...custom]){
      pressed(pick,sameFeet(ctx.s,item.identity,side,pose()))
    }
  }
  function filter(){
    const text=search.value.trim().toLowerCase()
    let visible=0
    for(const {card,item} of custom){
      card.hidden=!item.name.toLowerCase().includes(text)
      if(!card.hidden)visible++
    }
    empty.hidden=visible>0
    own.hidden=!visible
    own.scrollTop=0
  }
  search.oninput=filter

  // Library writes outlive the current panel. A late read must not put a
  // deleted entry back, or clear the list after a successful save.
  let revision=0
  async function reload(){
    const version=++revision
    error.hidden=true
    try{
      const items=await listFeet()
      if(!grid.isConnected||version!==revision)return
      custom.length=0
      own.replaceChildren(...items.map(item=>tile(item,true)))
      saved.hidden=!items.length
      count.textContent='My presets · '+items.length
      search.hidden=items.length<=6
      search.value=''
      filter()
      refresh()
    }catch(e){
      if(version!==revision)return
      saved.hidden=true
      problem.textContent=e.message||'Could not load your presets.'
      error.hidden=false
    }
  }
  function editItem(action,item){
    const remove=action==='Delete'
    const label=action+' foot preset'
    const {dialog,main,close}=ctx.modal(label,{cls:'foot-library-dialog'})
    const input=attr(h('input'),{type:'text',maxlength:64,'aria-label':'Preset name',placeholder:'Preset name'})
    input.value=item?.name??''
    const cancel=button('Cancel',close,'','secondary')
    const issue=attr(info(''),{role:'alert'})
    const submit=button(remove?'Delete':item?'Rename':'Save preset',async()=>{
      if(!remove&&!input.value.trim()){
        issue.textContent='Enter a preset name.'
        input.focus()
        return
      }
      const busy=on=>{
        dialog.setAttribute('aria-busy',String(on))
        input.disabled=submit.disabled=cancel.disabled=dialog.querySelector('.modal-top button').disabled=on
      }
      busy(true)
      try{
        if(remove)await deleteFeet(item.id)
        else if(item)await renameFeet(item.id,input.value.trim())
        else await saveFeet(input.value.trim(),captureFeet(ctx.s,side))
        close()
        ctx.notify(remove?'Foot preset deleted':item?'Foot preset renamed':'Foot preset saved to My presets')
        await reload()
      }catch(e){
        busy(false)
        issue.textContent=e.message||'Could not update your presets.'
        if(!remove)input.focus()
      }
    },remove?'Trash2':'Save','primary')
    dialog.oncancel=e=>{if(submit.disabled)e.preventDefault()}
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();submit.click()}}
    if(remove)main.append(h('p','','Delete “'+item.name+'”? Characters using this preset will keep their current feet.'))
    else main.append(input,info(item?'This name is shown across projects in this browser.':
      'Save '+target+' with shape, nails, skin details, resting curl and toe pose. Available to every project in this browser.'))
    main.append(issue,div('modal-bottom',cancel,submit))
    if(remove)cancel.focus()
    else input.select()
  }
  function tile(item,personal){
    const pick=attr(button('',()=>{
      if(sameFeet(ctx.s,item.identity,side,pose()))return
      ctx.edit(s=>applyFeet(s,item.identity,side,pose()))
    },'','foot-library-pick',item.description||item.name),{'aria-label':'Apply '+item.name+' to '+target})
    const thumb=attr(span('foot-library-thumb',footThumbnail(ctx,item)),{'aria-hidden':true})
    pick.append(thumb,span('foot-library-name',item.name),icon('Check',12))
    const card=div('foot-library-card',pick)
    if(personal){
      const more=tool('Ellipsis','Foot preset options · '+item.name,()=>ctx.showMenu(more,[
        ['Rename preset','FileText',()=>editItem('Rename',item)],
        ['Delete preset','Trash2',()=>editItem('Delete',item)]
      ]),'foot-library-menu')
      card.append(more)
    }
    const cards=personal?custom:builtIn
    cards.push({item,pick,card})
    return card
  }
  const save=button('Save current',()=>editItem('Save'),'Plus','secondary small','Save '+target+' as a reusable foot preset')
  const include=toggle('Include toe pose',pose().pose,on=>{ctx.footPoseIncluded=on;refresh()})
  include.title='Turn off to keep the current toe bends and spread when applying a preset.'
  grid.append(...starter.feet.map(item=>tile(item,false)))
  ctx.watch(refresh)
  reload()
  return attr(div('foot-library stack',titleRow('Foot identity',save),grid,saved,error,include),
    {role:'group','aria-label':'Foot identity presets'})
}
