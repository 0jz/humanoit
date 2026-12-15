import {hasClothing} from './visibility.js'
import {garmentDevice} from './cloth-host.js'
import {outfitLibrary,switchTop} from './library.js'
import {addGarmentPreset,garmentPresets,presetRegions} from './atelier.js'
import {attr,button,choose,div,h,icon,info,pressed,readFile,section,select,span,titleRow,tool} from '../app/ui.js'
import {addGarment,createWardrobe,duplicateGarment,fabrics,moveGarment,removeGarment,
  resetRegion,selectedGarment,setFabric,templates} from './wardrobe.js'
import {applyZfab} from './wardrobe-zfab.js'
import {garmentFields} from './panel-fields.js'
import {damageRegions,supportsContact} from './definitions.js'
import './panel.css'

function visible(s){s.look.clothing=true;s.look.shade='studio'}
const testNote='Test changes · excluded from saves and exports'

function imports(ctx){
  const ui=ctx.clothing
  const file=div('garment-files',
    button('Garment or 2D block (.zmod)',()=>ui.importGarment(),'FileJson2','link'),
    selectedGarment(ctx.s.wardrobe)?.type==='custom'?button('Add block to pattern',()=>ui.importGarment(true),'Plus','link'):null,
    button('Fit GLB',()=>ctx.addGarment('outer'),'FileBox','link'))
  file.hidden=true
  const load=attr(button('Import',()=>{
    file.hidden=!file.hidden
    load.setAttribute('aria-expanded',String(!file.hidden))
  },'Upload','secondary small'),{'aria-expanded':'false'})
  return {load,file}
}

export function garmentLibrary(ctx){
  const {load,file}=imports(ctx)
  const add=kind=>ctx.edit(s=>{
    if(kind==='custom'){
      addGarment(s.wardrobe??=createWardrobe(),'custom')
      visible(s)
    }else addGarmentPreset(s,kind)
    ctx.clothing.showOutfit()
  },'commit',{panel:true})
  const cards=garmentPresets.map(({id,name,type})=>{
    const image=attr(h('img'),{src:'./thumbs/garments/'+type+'.webp',alt:''})
    const pick=button('',()=>add(id),'','garment-template','Add '+name)
    pick.append(image,span('',name,icon('Plus',14)))
    return attr(pick,{'aria-label':'Add '+name})
  })
  return div('param-body garment-inspector',div('garment-header stack',
    titleRow('Add garment',span('hint','Built-in')),div('garment-library',cards),
    div('garment-sources',load,button('New pattern',()=>add('custom'),'Plus','secondary small')),file,
    outfitLibrary(ctx)))
}

function header(ctx,items){
  const {load,file}=imports(ctx)
  const open=button('Add garment',()=>ctx.switchSub('Library'),'Plus','primary small')
  const box=div('garment-header stack',titleRow('Layers',div('garment-actions',load,open)),file)
  if(items.length){
    box.append(div('garment-layers',items.map((item,i)=>layer(ctx,item,i,items))))
  }else box.append(info('No layers yet. Add a garment from the library or import your own.'))
  if(hasClothing(ctx.s)&&(ctx.s.look.clothing===false||ctx.s.look.shade!=='studio')){
    box.append(button(ctx.s.look.clothing===false?'Show clothing':'View materials',
      ()=>ctx.edit(visible,'commit',{panel:true}),'Eye','secondary fill'))
  }
  return box
}

// The stack reads outside to inside. A drag previews the destination only.
// The actual move is a single undoable edit on release, including on touch.
function layer(ctx,item,index,items){
  const isActive=ctx.s.wardrobe.selected===item.id
  const isShown=item.visible!==false
  const patch=span('garment-swatch')
  ctx.watch(()=>{patch.style.backgroundColor=item.regions.whole.material.color})
  const choice=pressed(button('',()=>ctx.clothing.select(item.id,item.region),'','garment-pick',item.name),isActive)
  const fabric=item.regions.whole.zfab?.name||fabrics[item.regions.whole.fabric]?.name
  const type=span('garment-type',item.side==='both'&&templates[item.type].side?'Linked pair':fabric)
  choice.append(patch,span('garment-title',item.name),type)
  choice.setAttribute('aria-label',item.name)
  if(!isActive&&damageRegions(item).length){
    const label=type.textContent
    ctx.watch(()=>{
      const dirty=ctx.clothing.hasDraft(item.id)
      type.textContent=dirty?'Test changes':label
      type.classList.toggle('garment-test-note',dirty)
      choice.title=dirty?item.name+' · '+testNote:item.name
    })
  }
  const update=fn=>ctx.edit(s=>fn(s.wardrobe,s),'commit',{panel:true})
  const eye=tool(isShown?'Eye':'EyeOff',(isShown?'Hide ':'Show ')+item.name,()=>update((wardrobe,s)=>{
    const target=wardrobe.items.find(x=>x.id===item.id)
    target.visible=!isShown
    if(target.visible)visible(s)
  }))
  const tailored=i=>templates[i.type]?.fitted||i.type==='sandTop'
  const swap=!isShown&&tailored(item)&&items.some(i=>tailored(i)&&i.visible)?
    tool('ArrowRightLeft','Wear '+item.name+' instead',()=>switchTop(ctx,item.id)):null
  const grip=attr(h('button','garment-grip'),{'aria-label':'Move '+item.name,title:'Drag or press ↑ / ↓ to reorder'})
  grip.disabled=items.length<2
  const row=div('garment-layer',grip,choice,swap,eye)
  row.classList.toggle('invisible-garment',!isShown)
  row.classList.toggle('active',isActive)
  const move=target=>{
    if(target<0||target>=items.length||target===index)return
    update(wardrobe=>moveGarment(wardrobe,item.id,target))
  }
  grip.onkeydown=e=>{
    const d=e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0
    if(!d)return
    e.preventDefault()
    move(index+d)
    const active=document.querySelectorAll('.garment-grip')[Math.min(items.length-1,Math.max(0,index+d))]
    active?.focus()
  }
  grip.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return
    const list=[...row.parentElement.children]
    let target=index
    const clear=()=>list.forEach(el=>el.classList.remove('insert-before','insert-after'))
    grip.setPointerCapture(e.pointerId)
    grip.onpointermove=event=>{
      clear()
      const y=event.clientY
      target=list.findIndex(el=>el.getBoundingClientRect().bottom>=y)
      if(target===-1)target=list.length-1
      if(target!==index)list[target].classList.add(target<index?'insert-before':'insert-after')
    }
    grip.onpointerup=()=>move(target)
    grip.onlostpointercapture=()=>{
      clear()
      grip.onpointerup=grip.onpointermove=null
    }
  }
  return row
}

// Region resets keep the garment ID. Release its test only after the edit
// has run, and reattach it if the editor rolls back a failed scene update.
function replaceSettings(ctx,item,change){
  const ui=ctx.clothing,project=ctx.s
  if(!ui.confirmReplace(item.id))return
  let restore
  ctx.edit(s=>{
    change(s.wardrobe)
    if(damageRegions(item).length)restore=ui.clearTests(item.id)
  },'commit',{panel:true})
  if(restore&&project!==ctx.s){
    restore()
    ctx.draw(false,false,true)
    ctx.repaint()
  }
}

function garmentHeader(ctx,item,key){
  const ui=ctx.clothing
  const edit=fn=>ctx.edit(s=>fn(s.wardrobe,s),'commit',{panel:true})
  const name=attr(h('input','garment-name'),{'aria-label':'Garment name',maxlength:80,spellcheck:false,title:'Rename garment'})
  name.value=item.name
  name.onkeydown=e=>{
    if(e.key==='Enter')name.blur()
    if(e.key==='Escape'){e.stopPropagation();name.value=item.name;name.blur()}
  }
  name.onchange=()=>{
    const value=name.value.trim()
    if(value&&value!==item.name)ctx.edit(s=>{selectedGarment(s.wardrobe).name=value},'commit',{scene:false,panel:true})
    else name.value=item.name
  }
  const save=tool('Download','Save garment',()=>ui.saveGarment())
  const duplicate=tool('Copy','Duplicate garment',()=>edit(wardrobe=>{
    duplicateGarment(wardrobe,item.id)
    ui.draftSelection=null
  }))
  const remove=tool('Trash2','Remove garment',()=>replaceSettings(ctx,item,wardrobe=>{
    removeGarment(wardrobe,item.id)
    ui.draftSelection=null
  }),'garment-remove')
  const pattern=item.pattern?pressed(button('Pattern',()=>ui.togglePattern(),'Columns2','secondary small'),ui.pattern):null
  const side=!templates[item.type].side?null:select('Wear on',[['both','Both legs'],['left','Left leg'],['right','Right leg']],item.side,
    value=>edit(wardrobe=>{selectedGarment(wardrobe).side=value}),'garment-side')
  const region=item.regions[key]
  const list=Object.entries(item.regions).map(([k,r])=>[k,r.name])
  const pick=value=>ui.select(item.id,value)
  const regions=list.length>5||list.some(([,n])=>n.length>12)?
    select('Garment region',list,key,pick):
    choose('Garment region',list,key,pick,'garment-regions')
  const presets=region.zfab?{imported:region.zfab.name,...fabrics}:fabrics
  const preset=select('Fabric preset',presets,region.zfab?'imported':region.fabric,id=>{
    if(id!=='imported')edit(wardrobe=>setFabric(selectedGarment(wardrobe),key,id))
  })
  preset.title='Replace fabric and shader settings, keeping the dye'
  const load=item.pattern?tool('Upload','Import fabric (.zfab)',async()=>{
    const file=await readFile('.zfab')
    if(!file||!load.isConnected)return
    if(file.size>32000000)return ctx.notify('Choose a .zfab smaller than 32 MB.',true)
    try{
      const data=await file.arrayBuffer()
      if(load.isConnected)edit(wardrobe=>applyZfab(selectedGarment(wardrobe),key,data))
    }catch(e){ctx.notify(e.message||'Could not read that fabric.',true)}
  }):null
  const scope=key==='whole'&&list.length>1?'All regions':region.name
  const header=div('stack garment-controls',
    div('split',name,div('garment-actions',pattern,side,save,duplicate,remove)),
    regions,div('split',span('garment-title',scope),div('garment-actions garment-fabric',icon('SwatchBook'),preset,load)))
  if((templates[item.type].fitted||item.pattern)&&item.visible&&ctx.s.look.clothing!==false)header.append(drapeControls(ctx,item))
  if(region.zfab)header.append(info('Physical controls approximate this fabric. The original coefficients are saved with it.'))
  if(item.visible===false)header.append(button('Show '+item.name,()=>edit((wardrobe,s)=>{
    selectedGarment(wardrobe).visible=true;visible(s)
  }),'Eye','secondary'))
  return header
}

function drapeControls(ctx,item){
  const ui=ctx.clothing,busy=ui.baking===item.id
  const status=attr(span('garment-title'),{'aria-live':'polite'})
  const start=button(busy?'Cancel':item.drape?'Rebake':'Bake drape',
    busy?ui.cancelBake:ui.bakeDrape,busy?'X':'Layers','secondary small',
    busy?'Cancel this NeDO bake':'Settle this garment against the current pose with NeDO and save its shape')
  start.disabled=!!ui.baking&&!busy
  const remove=item.drape&&!busy?tool('Trash2','Clear baked drape',()=>ctx.edit(s=>{
    ui.clearRest(item.id)
    delete selectedGarment(s.wardrobe).drape
  },'commit',{panel:true})):null
  ctx.watch(()=>{
    status.title=ui.restError(item.id)||''
    status.textContent=busy?'Settling…':ui.restStatus(item.id)??(item.drape?ui.baked(item.id)?'Baked':'Fit changed':item.pattern?garmentDevice():'CPU')
  })
  return div('split garment-bake',div('garment-actions',span('','NeDO'),status),div('garment-actions',start,remove))
}

// Keep a changed test visible even when a hit moves the inspector to a
// different region. These commands always address the whole selected item.
function damageControls(ctx,item,active){
  const ui=ctx.clothing
  const status=attr(span('garment-stats'),{'aria-live':'polite'})
  const changes=info(testNote)
  changes.classList.add('garment-test-note')
  const reason=info('')
  const bake=button('Bake damage',()=>ui.bakeDamage(),'Layers','primary small',
    'Save all tears and repairs on this garment, across both sides')
  const reset=button('Reset test',()=>ui.resetTest(),'RotateCcw','secondary small',
    'Discard this test and release its pins. Keep baked damage.')
  const restore=button('Restore intact',()=>ui.restoreIntact(),'','link',
    'Remove baked damage from this garment. Undo to restore it.')
  const root=div('garment-test stack',div('split',status,restore),changes,
    div('garment-actions',bake,reset),reason)
  function refresh(){
    const state=ui.damageStatus(item.id)
    root.hidden=active!=='Damage'&&!state.dirty&&!state.pins
    if(root.hidden)return
    const {openings,runs}=state
    const counts=openings+' opening'+(openings===1?'':'s')+' · '+runs+' run'+(runs===1?'':'s')
    const label=(state.dirty?'Test':state.baked?'Baked':'Intact')+' · '+counts
    if(status.textContent!==label)status.textContent=label
    changes.hidden=!state.dirty
    bake.disabled=!state.canBake
    reset.disabled=!state.canReset
    restore.hidden=active!=='Damage'&&!state.baked
    restore.disabled=!state.canRestore
    const message=ctx.pending?'':state.blockedReason||''
    if(reason.textContent!==message)reason.textContent=message
  }
  ctx.watch(refresh)
  return {root,refresh}
}

function inspection(ctx,item,key,test){
  const ui=ctx.clothing
  const legend=div('garment-legend')
  function showLegend(){
    const labels={
      strain:['−26%','Rest','+33%'],
      contact:['Clear','Contact','Firm'],
      damage:['Intact','Damage','Broken']
    }[ui.overlay]
    legend.hidden=!labels
    if(labels)legend.replaceChildren(span('',labels[0]),span('',labels[1]),span('',labels[2]))
  }
  showLegend()
  const overlays=[['none','Shaded'],['strain','Strain'],['contact','Contact']]
  if(test)overlays.push(['damage','Damage'])
  const map=choose('Garment overlay',overlays,ui.overlay,v=>{
    ui.overlay=v
    showLegend()
    for(const b of map.children)pressed(b,b.dataset.id===v)
  })
  for(const button of map.children)button.setAttribute('aria-label',button.textContent+' overlay')
  const stretch=span(''),damage=span('')
  const stats=div('split garment-stats',stretch,damage)
  const refresh=()=>{
    if(!stats.isConnected)return
    const value=ui.diagnostics(item.id)
    const display=v=>Number.isFinite(v)?Math.round(v*100)+'%':'—'
    stretch.textContent='Peak stretch　'+display(value?.strain)
    damage.textContent=test?'Damage　'+display(value?.damage):'Contact　'+display(value?.contact)
    test?.refresh()
    setTimeout(refresh,220)
  }
  queueMicrotask(refresh)
  const reset=button('Reset '+(key==='whole'?'garment':item.regions[key].name.toLowerCase()),()=>replaceSettings(ctx,item,wardrobe=>{
    resetRegion(selectedGarment(wardrobe),key,presetRegions(item))
  }),'RotateCcw','link','Restore original settings for this region')
  return div('stack garment-inspection',div('split',h('h3','','Inspect'),reset),map,legend,stats)
}

export function clothingPanel(ctx,legacyPanel){
  const wardrobe=ctx.s.wardrobe,items=wardrobe?.items||[]
  const area=div('param-body garment-inspector',header(ctx,items))
  const ui=ctx.clothing,item=wardrobe&&selectedGarment(wardrobe)
  if(item){
    const key=item.regions[item.region]?item.region:'whole'
    const sections=[]
    if(item.pattern||key==='bodice'&&!templates[item.type].draped||Object.keys(item.regions[key].fit).length)sections.push('Fit')
    sections.push('Material')
    if(supportsContact(item,key))sections.push('Contact')
    const eligible=damageRegions(item)
    if(eligible.includes(key))sections.push('Damage')
    const active=sections.includes(ui.section)?ui.section:sections[0]
    const controls=garmentHeader(ctx,item,key)
    if(sections.length>1)controls.append(choose('Garment properties',sections,active,v=>{
      ui.section=v
      ctx.panel(true)
    }))
    const test=eligible.length?damageControls(ctx,item,active):null
    if(test)controls.append(test.root)
    area.append(controls,...garmentFields(ctx,item,key,active),inspection(ctx,item,key,test))
  }
  const base=section(ctx,'Imported meshes & fabric',[legacyPanel],false,null,'garment')
  base.classList.add('garment-legacy')
  area.append(base)
  return area
}
