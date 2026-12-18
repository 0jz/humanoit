import {activePipeline,pipelineValues,setPipelineValues} from '../studio/preview-pipelines.js'
import {previewStyle,previewStyles,setPreviewStyle} from './preview-styles.js'
import {$,attr,button,div,h,icon,info,row,select,slider,span,titleRow,toggle} from './ui.js'

export function changePipeline(ctx,value){
  if(previewStyle(ctx.s.look)===value)return
  ctx.edit(s=>setPreviewStyle(s.look,value),'commit',{panel:true})
}

// Mount the same project picker in Viewport and Scene. Keep application
// preference edits separate from the project's immediate preview choice.
export function pipelinePicker(ctx,watch){
  const list=select('Render pipeline',previewStyles,previewStyle(ctx.s.look),id=>changePipeline(ctx,id))
  const buttonEl=button('Settings',()=>pipelineDialog(ctx),'SlidersHorizontal','secondary')
  buttonEl.setAttribute('aria-haspopup','dialog')
  const field=$('select',list)
  function sync(){
    const p=activePipeline(ctx.s.look)
    if(field.value!==p.value)field.value=p.value
    const label=p.label+' settings'
    if(buttonEl.title!==label){
      buttonEl.title=label
      buttonEl.setAttribute('aria-label',label)
    }
  }
  watch(sync)
  return div('pipeline-picker',titleRow('Render pipeline'),div('split',list,buttonEl))
}

export function pipelineDialog(ctx){
  const p=activePipeline(ctx.s.look)
  const values=pipelineValues(p,ctx.s.look),draft={...values}
  const hasFace=ctx.stage.figure.animeFaceActive||ctx.stage.reference?.figure.animeFaceActive
  const unavailable=f=>f.requiresAnimeFace&&!hasFace
  const faceHint='Enable Anime face rig in Body → Params to adjust Face shading.'
  const refresh=[]
  const controls={watch(fn){refresh.push(fn);fn()}}
  let live=false
  const {main,dialog,close}=ctx.modal(p.label+' settings',{cls:'pipeline-settings',onDismiss:discard})
  // The native Escape action closes a dialog without clicking a button.
  dialog.addEventListener('cancel',discard)
  dialog.addEventListener('close',discard,{once:true})
  const head=$('h2',dialog)
  head.prepend(icon(p.icon))
  function discard(){
    if(!live)return
    live=false
    ctx.stage.previewPipeline()
    ctx.guides?.paint()
  }
  function preview(){
    live=true
    ctx.stage.previewPipeline({id:p.id,settings:draft})
    ctx.guides?.paint()
  }
  function field(f){
    const read=()=>draft[f.id]
    const write=value=>{
      if(read()===value)return
      draft[f.id]=value
      preview()
    }
    if(f.type==='boolean'){
      const box=toggle(f.label,read(),write)
      controls.watch(()=>$('input',box).checked=read())
      return box
    }
    if(f.type==='color'){
      const input=attr(h('input'),{type:'color','aria-label':f.label})
      const hex=span()
      input.oninput=()=>{write(input.value);hex.textContent=input.value}
      controls.watch(()=>{input.value=read();hex.textContent=read()})
      return row(f.label,div('pipeline-color',hex,input))
    }
    return slider(controls,f,read,write,unavailable(f)?{disabled:()=>true,title:()=>faceHint}:{})
  }
  const reset=button('Reset',()=>{
    Object.assign(draft,pipelineValues(p))
    for(const update of refresh)update()
    preview()
  },'RotateCcw','link','Restore '+p.label+' defaults')
  function apply(){
    const changed=p.fields.some(f=>draft[f.id]!==values[f.id])
    discard()
    close()
    if(changed)ctx.edit(s=>setPipelineValues(s.look,p,draft))
  }
  const description=p.fields.some(unavailable)?p.description+' '+faceHint:p.description
  main.append(info(description),div('pipeline-fields',p.fields.map(field)),
    div('modal-bottom',reset,button('Cancel',close,'','secondary'),button('Apply',apply,'','primary')))
}
