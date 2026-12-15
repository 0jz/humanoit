import silver from '../content/silver-jewelry.json' with {type:'json'}
import {accessoryPackage} from '../content/accessories.js'

// Built-ins are shared by the inspector, wardrobe reader and motion workers.
// Keep constructors and mutable state out of these declarations.
const knitRegions=Object.freeze(['whole','leg','heel','toe'])
const none=Object.freeze([])

// Preserve the template IDs used by projects from before package support.
export const includedAccessories=accessoryPackage(silver)
export const jewelry=Object.fromEntries(includedAccessories.designs.map(d=>[d.id,d]))
export const templates={
  accessory:{name:'Accessory',surface:'jewelry',fabric:'woven'},
  ...Object.fromEntries(Object.entries(jewelry).map(([key,design])=>[key,{...design,surface:'jewelry',fabric:'woven'}])),
  sandTop:{name:'Sand crop top',fabric:'jersey',surface:'tailored',stretchFit:true,coverage:'meshTop'},
  sandShorts:{name:'Sand track shorts',fabric:'jersey',surface:'tailored',stretchFit:true,coverage:'meshShorts'},
  stocking:{name:'Sheer stockings',fabric:'hosiery',surface:'fitted',side:'both',coverage:'fittedStockings',
    contact:'band',damage:knitRegions},
  ribbon:{name:'Satin ribbon',fabric:'satin',surface:'fitted',side:'left',contact:'band',slide:true},
  skirt:{name:'Flared skirt',fabric:'woven',surface:'loose',color:'#49465a'},
  shirt:{name:'Sleeveless top',fabric:'jersey',surface:'loose',color:'#c0b2a5'},
  dress:{name:'Dress',fabric:'satin',surface:'loose',color:'#703e53'},
  sweater:{name:'Foldover sweater',fabric:'wool',surface:'tailored',fitted:true,coverage:'meshTop'},
  jacket:{name:'Ribbon jacket',fabric:'woven',surface:'tailored',fitted:true,coverage:'meshTop'},
  suntunic:{name:'Sunburst tunic',fabric:'satin',surface:'couture',draped:true,contact:'belt'},
  sunveil:{name:'Ruby veil & mantle',fabric:'satin',surface:'couture',draped:true},
  custom:{name:'New pattern',fabric:'woven',surface:'loose'}
}

export const damageHold=Object.freeze({
  key:'hold',label:'Hold time',type:'number',unit:'s',min:.1,max:10,step:.05,default:1
})

function definition(item){
  if(item&&Object.hasOwn(templates,item.type))return templates[item.type]
}

// Couture owns its cut. Other garments with an authored pattern use the loose solver.
export function surfaceFamily(item){
  const family=definition(item)?.surface
  return item?.pattern&&family!=='couture'?'loose':family
}

export function underLayer(look,items){
  if(look.clothing===false)return look
  const flags={meshTop:false,meshShorts:false,fittedStockings:false}
  for(const item of items){
    if(!item.visible)continue
    const key=definition(item)?.coverage
    if(key)flags[key]=true
  }
  if(!flags.meshTop&&!flags.meshShorts&&!flags.fittedStockings)return look
  return {...look,...flags,stockings:flags.fittedStockings?0:look.stockings}
}

export function contactRegion(item){
  if(surfaceFamily(item)==='loose')return 'whole'
  const key=definition(item)?.contact
  if(key==='band'&&item.side==='both'&&item.regions?.band?.fit?.highTop)return
  return key
}

export function supportsContact(item,region){
  return !!region&&region===contactRegion(item)
}

export function damageRegions(item){
  return definition(item)?.damage??none
}

// Eligibility describes the cut. Gesture state, visibility, local damage
// switches and open holes are checked by the live tools at the actual hit.
export function supportsTool(item,tool,region='whole'){
  const template=definition(item)
  if(!template||item.regions&&!Object.hasOwn(item.regions,region))return false
  if(template.surface==='jewelry')return tool==='select'
  switch(tool){
    case 'select':case 'pull':case 'pin':return true
    case 'slide':return !!template.slide
    case 'tear':case 'repair':return damageRegions(item).includes(region)
    default:return false
  }
}
