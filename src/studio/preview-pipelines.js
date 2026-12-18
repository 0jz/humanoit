// A pipeline owns its saved key, picker entry, settings schema and how to
// project the settings onto a frame. The display look is never serialized.
// 'value' preserves the existing material picker identifiers and shortcuts.
const percent=(id,label,initial=50,max=100,min=0)=>({id,label,type:'number',min,max,step:1,unit:'%',default:initial})
const color=(id,label,value)=>({id,label,type:'color',default:value})
const toggle=(id,label,value)=>({id,label,type:'boolean',default:value})
function lighting(look,p){
  // Scene remains the light rig for every pipeline. Gains are relative to
  // its authored levels, so a changed mood never compounds an adjustment.
  const settings={...look,exposure:(look.exposure??0)+p.exposure}
  for(const id of ['key','fill','ambient','edge']){
    const key=id+'Power'
    settings[key]=(look[key]??100)*p[id]/100
  }
  if(look.rimIndependent)settings.rimPower=(look.rimPower??100)*p.edge/100
  return settings
}

const angle=(id,label,initial,min,max)=>({id,label,type:'number',min,max,step:1,unit:'°',default:initial})
export const animeFields=[
  angle('azimuth','Light direction',-14,-180,180),angle('elevation','Light height',45,-30,90),
  percent('shadow','Shadow strength'),percent('bands','Shadow bands'),percent('softness','Edge softness'),
  percent('warmth','Shadow warmth'),{...percent('faceLight','Face shading'),requiresAnimeFace:true},
  percent('relief','Back shading'),
  percent('highlight','Highlights'),percent('ink','Line weight'),percent('detailInk','Inner lines')
]

export const pipelines=[
  {
    id:'realistic',value:'studio',label:'Realistic',icon:'Sun',shade:'studio',style:'realistic',
    description:'Adjust the studio lighting for this preview. The light rig in Scene stays unchanged.',
    fields:[
      {id:'exposure',label:'Exposure offset',type:'number',min:-2,max:2,step:.05,default:0,unit:'EV'},
      percent('key','Key light',100,200),percent('fill','Fill light',100,200),
      percent('ambient','Ambient light',100,200),percent('edge','Rim and back lights',100,200)
    ],
    resolve:lighting,
    preview:({light},look)=>light.setMood(look.light,look)
  },{
    id:'anime',value:'anime-studio',label:'Anime',icon:'Brush',shade:'studio',style:'anime',
    description:'Rotate the light around the character. Outer contours and painted details have separate controls.',
    fields:animeFields,
    resolve:(look,p)=>({...look,animeShading:p}),
    preview:({figure},look)=>figure.updateAnimeShading(look)
  },{
    id:'clay',value:'clay',label:'Clay',icon:'Box',shade:'clay',
    description:'Inspect the surface with a single material. Lower roughness gives a glossier finish.',
    fields:[percent('roughness','Roughness',72),color('tint','Clay color','#b8b8b9')],
    resolve:(look,p)=>({...look,clayShading:p}),
    preview:({figure},look)=>figure.updateClayShading(look)
  },{
    id:'wire',value:'wire',label:'Wire',icon:'Grid3X3',shade:'wire',
    description:'Inspect mesh edges and see how the surface is constructed.',
    fields:[percent('opacity','Line opacity',60),color('color','Line color','#26223f'),toggle('xray','Show hidden edges',false)],
    resolve:(look,p)=>({...look,wireShading:p}),
    preview:({wire},look)=>wire.update(true,look.wireShading)
  },{
    id:'rig',value:'rig',label:'Rig',icon:'Bone',shade:'rig',
    description:'Adjust the skeleton overlay. Pose editing keeps its own handles.',
    fields:[percent('opacity','Overlay opacity',100),percent('joints','Joint size',100,200,25),
      percent('width','Bone width',100,200,25),toggle('fingers','Finger joints',true)],
    resolve:(look,p)=>({...look,rigOverlay:p})
  }
]

export function activePipeline(look){
  const shade=look.shade||'studio'
  return pipelines.find(p=>p.shade===shade&&(!p.style||p.style===(look.renderStyle||'realistic')))??pipelines[0]
}

export function selectPipeline(look,value){
  const p=pipelines.find(p=>p.value===value)
  if(!p)return
  look.shade=p.shade
  // Diagnostics preserve the last character style and its face rig.
  if(p.style)look.renderStyle=p.style
}

export function pipelineValues(p,look={}){
  const data=look.pipelineSettings?.[p.id]
  return Object.fromEntries(p.fields.map(f=>[f.id,data?.[f.id]??f.default]))
}

function valid(field,value){
  if(field.type==='number')return Number.isFinite(value)&&value>=field.min&&value<=field.max
  if(field.type==='color')return typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)
  return field.type==='boolean'&&typeof value==='boolean'
}

function checked(p,data){
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Invalid '+p.label+' settings')
  const result={}
  for(const [id,value] of Object.entries(data)){
    const field=p.fields.find(f=>f.id===id)
    if(!field||!valid(field,value))throw Error('Invalid '+p.label+' setting: '+id)
    if(value!==field.default)result[id]=value
  }
  return result
}

export function setPipelineValues(look,p,data){
  const next={...look.pipelineSettings},settings=checked(p,data)
  if(Object.keys(settings).length)next[p.id]=settings
  else delete next[p.id]
  if(Object.keys(next).length)look.pipelineSettings=next
  else delete look.pipelineSettings
}

export function checkPipelines(look){
  if(!pipelines.some(p=>p.shade===look.shade))look.shade='studio'
  if(look.renderStyle!==undefined&&!pipelines.some(p=>p.style===look.renderStyle))look.renderStyle='realistic'
  const data=look.pipelineSettings
  if(data!==undefined&&(!data||typeof data!=='object'||Array.isArray(data)))throw Error('Invalid render pipeline settings')
  delete look.pipelineSettings
  if(look.animeShading!==undefined){
    setPipelineValues(look,pipelines.find(p=>p.id==='anime'),look.animeShading)
    delete look.animeShading
  }
  for(const [id,values] of Object.entries(data??{})){
    const p=pipelines.find(item=>item.id===id)
    if(!p)throw Error('Unknown render pipeline: '+id)
    setPipelineValues(look,p,values)
  }
}

// Both live motion frames and the modal preview read the same projection.
// Drafts never enter the project, attachment store or undo history.
export function resolvePipeline(look,draft){
  const p=activePipeline(look)
  const settings=draft?.id===p.id?draft.settings:pipelineValues(p,look)
  return {id:p.id,settings,look:p.resolve(look,settings),preview:p.preview}
}
