import {attr,button,choose,div,h,info,pressed,span,titleRow,toggle,tool} from './ui.js'
import {captureFace,useFace,sameFace} from './face-recipe.js'
import {checkedFace,listFaces,saveFace,removeFace,readProject,projectTypes} from './storage.js'
import {createPortraitSampler} from './auto-align/portrait-sampler.js'
import {cameraDefaults} from './reference-data.js'
import {hasRegions} from '../head/regions.js'
import {prepareEyeSurfaces} from '../portrait/eye-accessories.js'
import {prepareLookEyes} from '../portrait/eye-atlas.js'
import {prepareMakeup} from '../portrait/makeup-material.js'
import './face-library.css'

// Use an independent neutral portrait. The viewport might be showing the
// back of the head, a motion frame, a reference overlay or a wireframe.
async function portrait(ctx,recipe){
  const size=224,s=ctx.snapshot()
  useFace(s,recipe,true)
  s.head.expression={};s.head.rawExpression={}
  if(s.head.teeth)delete s.head.teeth.jawOpen
  s.pose='a';s.angles={};s.translations={};s.poseOffsets=null
  const l=s.look
  Object.assign(l,{shade:'studio',hair:'none',showHair:false,clothing:false})
  delete l.groom
  s.attachments={faceReferenceFront:{height:.234,x:0,y:.005,rotation:0,camera:{...cameraDefaults,pivot:0}}}
  if(hasRegions(s.head))await ctx.body.head.enableCreator()
  await Promise.all([prepareEyeSurfaces(l),prepareLookEyes(l),prepareMakeup(l.creatorMakeup)])
  const sampler=await createPortraitSampler(ctx,s,{photo:{width:size,height:size,ratio:1}})
  try{
    const {data}=await sampler.render()
    const canvas=Object.assign(h('canvas'),{width:size,height:size})
    const g=canvas.getContext('2d')
    g.putImageData(new ImageData(data,size,size),0,0)
    g.globalCompositeOperation='destination-over'
    g.fillStyle='#3b3938';g.fillRect(0,0,size,size)
    return canvas.toDataURL('image/jpeg',.9)
  }finally{sampler.dispose()}
}
export function faceLibrary(ctx){
  const local=ctx.faceScope!=='library'
  const list=div('saved-face-grid')
  const rows=ctx.s.faceLibrary||[]
  const scope=choose('Face collection',[['project','This project','Folder'],['library','My library','Library']],local?'project':'library',id=>{
    ctx.faceScope=id;ctx.panel(true)
  })
  const light=toggle('Include saved lighting',!!ctx.faceLight,v=>{ctx.faceLight=v;ctx.refresh()})
  const hint=info(local?'Save the project to keep these faces in its file.':'Available to every project in this browser.')
  function projectEdit(items){
    if(items.length>64)throw Error('This project already has 64 faces. Save a face to My library or remove an unused one.')
    ctx.edit(s=>{s.faceLibrary=items},'commit',{panel:true,scene:false})
  }
  async function put(row,inProject){
    if(inProject){
      const next=rows.filter(x=>x.id!==row.id)
      projectEdit([row,...next])
    }else{
      await saveFace(row)
      if(!local&&list.isConnected)ctx.panel(true)
    }
    ctx.notify(inProject?'Added '+row.name+' · Save the project to keep it.':'Saved '+row.name+' to My library.')
  }
  function nameFace(source,initial,existing){
    const {main,close}=ctx.modal(existing?'Rename face':'Save face')
    const input=attr(h('input','hair-name'),{'aria-label':'Face name',maxlength:64})
    input.value=initial.slice(0,64)
    const save=button(existing?'Rename':'Save face',async()=>{
      const name=input.value.trim()
      if(!name)return input.focus()
      close()
      try{
        if(existing)return await put({...existing,name},local)
        const recipe=captureFace(source)
        const thumb=await ctx.task('Rendering face portrait…',()=>portrait(ctx,recipe))
        if(!thumb||!list.isConnected)return
        await put(checkedFace({id:crypto.randomUUID(),name,thumb,...recipe}),local)
      }catch(e){ctx.error(e)}
    },'Save','primary')
    input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();save.click()}}
    main.append(input,info(local?'This project only. Save the project to keep your changes.':'All projects in this browser.'),
      div('modal-bottom',button('Cancel',close,'','secondary'),save))
    input.select()
  }
  function apply(row){
    if(sameFace(ctx.s,row,ctx.faceLight))return
    ctx.task('Applying '+row.name+'…',async()=>{
      const s=ctx.snapshot()
      useFace(s,row,ctx.faceLight)
      await ctx.replace(s,{fit:false,keep:true})
    })
  }
  const cards=[]
  function tile(row){
    const pick=attr(button('',()=>apply(row),'','saved-face-pick',row.name),{'aria-label':'Use face · '+row.name})
    pick.append(attr(h('img'),{alt:'',src:row.thumb}),span('',row.name))
    const menu=tool('Ellipsis','Face options · '+row.name,()=>ctx.showMenu(menu,[
      [local?'Copy to My library':'Copy to this project','Copy',async()=>{
        try{await put({...row,id:crypto.randomUUID()},!local)}catch(e){ctx.error(e)}
      }],
      ['Rename face','FileText',()=>nameFace(null,row.name,row)],
      null,
      ['Remove face','Trash2',async()=>{
        if(!window.confirm('Remove “'+row.name+'” from '+(local?'this project':'My library')+'? The active face and saved copies will stay unchanged.'))return
        try{
          if(local)projectEdit(rows.filter(x=>x.id!==row.id))
          else{await removeFace(row.id);if(list.isConnected)ctx.panel(true)}
        }catch(e){ctx.error(e)}
      }]
    ]),'saved-face-more')
    cards.push({row,pick})
    return div('saved-face',pick,menu)
  }
  const refresh=()=>{for(const {row,pick} of cards)pressed(pick,sameFace(ctx.s,row,ctx.faceLight))}
  function fill(entries){
    list.replaceChildren(...entries.map(tile))
    light.hidden=list.hidden=!entries.length
    refresh()
  }
  fill(local?rows:[])
  if(!local)listFaces().then(items=>{if(list.isConnected)fill(items)}).catch(e=>ctx.error(e))
  ctx.watch(refresh)
  const file=attr(h('input'),{type:'file',accept:projectTypes,'aria-label':'Face source project'})
  file.hidden=true
  file.onchange=async()=>{
    const chosen=file.files?.[0]
    file.value=''
    if(!chosen)return
    const source=await ctx.task('Reading face…',async()=>{
      const s=await readProject(new Uint8Array(await chosen.arrayBuffer()),ctx.library,{faceOnly:true})
      captureFace(s)
      return s
    })
    if(source&&list.isConnected)nameFace(source,chosen.name.replace(/\.(humanoit|ultrahuman|forma)$/i,''))
  }
  const tools=div('saved-face-actions',
    button('Import face',()=>file.click(),'FileUp','link','Copy the active face from another Humanoit project'),
    button('Save current',()=>nameFace(ctx.s,ctx.s.name),'Plus','secondary','Save the current face to this collection'))
  return div('pad stack saved-faces',titleRow('Face library',tools),scope,list,light,hint,file)
}
