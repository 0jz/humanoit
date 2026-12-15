import {addGarment,createGarment,createWardrobe,editRegion,moveGarment,setFabric} from './wardrobe.js'
import {applySheerKnit} from './stocking-material.js'
import {applyKnifePleats} from './pleated-skirt.js'

// Fit each preset to its wearer with fresh garment IDs and drape.
export const garmentPresets=[
  {id:'sandTop',type:'sandTop',name:'Sand crop top'},
  {id:'sandShorts',type:'sandShorts',name:'Sand track shorts'},
  {id:'sweater',type:'sweater',name:'Foldover sweater'},
  {id:'pleats',type:'skirt',name:'Knife-pleated skirt'},
  {id:'tights',type:'stocking',name:'Sheer tights'},
  {id:'garter',type:'ribbon',name:'Satin garter'}
]
const outsideIn=['ribbon','sweater','skirt','sandTop','sandShorts','stocking']

const alternatives={
  sweater:['sandTop'],pleats:['sandShorts'],
  sandTop:['sandTop','sweater','jacket'],sandShorts:['sandShorts','skirt']
}

export function addGarmentPreset(state,kind){
  const preset=garmentPresets.find(p=>p.id===kind)
  if(!preset)throw Error('Choose a valid garment preset.')
  const w=state.wardrobe??=createWardrobe()
  // Keep the starter pieces as editable alternatives when changing looks.
  const item=addGarment(w,preset.type,{name:preset.name,preset:kind})
  for(const other of w.items)if(other!==item&&alternatives[kind]?.includes(other.type))other.visible=false
  state.look.clothing=true
  state.look.shade='studio'
  configure(item,kind)
  if(kind==='tights')state.look.stockings=0
  if(kind==='pleats')state.look.skirt=false
  // Insert beneath outer pieces even if tights are added last. Never
  // reorder layers the user already arranged.
  const depth=outsideIn.indexOf(item.type)
  const index=w.items.findLastIndex(i=>{
    const layer=outsideIn.indexOf(i.type)
    return layer>=0&&layer<depth
  })
  if(index>0)moveGarment(w,item.id,index)
  return item
}

function configure(item,kind,knitVersion=2){
  if(kind==='garter'){
    setFabric(item,'whole','satin')
    editRegion(item,'whole','material','shader','woven')
    editRegion(item,'whole','material','color','#b1b2b0')
    const {band,bow}=item.regions
    band.fit.height=100
    Object.assign(band.contact,{width:16,ratio:78,stiffness:105,depth:1.5,bulge:65})
    Object.assign(bow.fit,{fan:true,turn:10})
    item.region='whole'
  }else if(kind==='tights'){
    item.damageProfile='staged'
    applySheerKnit(item,knitVersion)
    item.regions.band.fit.highTop=true
    item.regions.band.contact.enabled=false
    item.region='leg'
  }else if(kind==='pleats'){
    applyKnifePleats(item)
    editRegion(item,'whole','material','color','#6d8356')
    editRegion(item,'whole','material','weaveTiling',14.5)
  }
}

// Keep Reset tied to the design after renaming, duplicating or reopening it.
// Legacy garments without a preset still use their original template defaults.
export function presetRegions(item){
  if(!garmentPresets.some(p=>p.id===item.preset&&p.type===item.type))return
  const base=createGarment(item.type,{id:item.id})
  // A reset retains each region's chosen response, including legacy tights.
  configure(base,item.preset,key=>item.regions[key].material.knitVersion??1)
  return base.regions
}
