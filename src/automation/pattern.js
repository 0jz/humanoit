import {checkWardrobeSize} from '../clothing/wardrobe-size.js'
import {addGarment,createWardrobe,createGarment,editRegion,fabrics,setFabric,syncRegions} from '../clothing/wardrobe.js'
import {meshPattern,edgeLength,normalizePattern} from '../clothing/pattern.js'
import {CommandError} from './errors.js'

// Limit work before triangulation. A few points with large coordinates or
// many long repeated seam spans can expand into millions of lattice samples.
export function checkPattern(item){
  const p=item.pattern
  if(!p)return
  const dense=()=>{throw new CommandError('Pattern too dense. Increase spacing, simplify the cut or reduce the number of stitches.')}
  let lattice=0,edges=0
  const spacing=p.spacing||30
  const panels=new Map()
  for(const panel of p.panels){
    panels.set(panel.id,panel)
    const x=[],y=[]
    for(const [edge,pt] of panel.points.entries()){
      x.push(pt.x);y.push(pt.y)
      if(pt.cx!=null){x.push(pt.cx);y.push(pt.cy)}
      edges+=Math.ceil(edgeLength(panel,edge)/spacing)
    }
    const width=Math.max(...x)-Math.min(...x),height=Math.max(...y)-Math.min(...y)
    lattice+=(1+width/spacing)*(1+height/spacing)
  }
  if(lattice>24000||edges>6000||p.pins.length>1024)dense()
  let stitches=0
  const length=s=>edgeLength(panels.get(s.panel),s.edge,s.start,s.end)
  for(const {a,b} of p.seams)stitches+=1+Math.ceil(Math.max(length(a),length(b))/spacing)
  if(stitches>4000||lattice*(edges+2*stitches+p.pins.length)>24e6)dense()
  let mesh
  try{mesh=meshPattern(p,{item})}
  catch{throw new CommandError('Could not mesh the pattern. Check seam spans, panel outlines and spacing.')}
  const vertices=mesh.positions.length/3,triangles=mesh.indices.length/3
  if(vertices>16000||mesh.seams.length>8000)dense()
  if(!triangles||!mesh.positions.every(Number.isFinite)||!mesh.rest.every(Number.isFinite))
    throw new CommandError('Invalid pattern surface. Check panel arrangement and dimensions.')
  return {vertices,triangles}
}

// Normalize and validate in isolation. Never publish part of a seam edit
// or share a material object between the staged and live garments.
function block(item,kind){
  if(item){
    if(!item.pattern)throw new CommandError('Choose a sewn pattern layer, not a fitted garment.')
    if(kind&&kind!==item.type)throw new CommandError('Changing the block kind requires a new layer.')
    return item
  }
  if(!kind)throw new CommandError('Choose a sewing block by kind or supply an existing layer id.')
  return createGarment(kind)
}

export function readPattern(item,args,version){
  if(item&&args.kind)throw new CommandError('Specify a layer id or a new block kind, not both.')
  const {pattern,name,regions}=block(item,args.kind)
  return {version,id:item?.id,name,pattern,fabrics:Object.keys(fabrics),
    regions:Object.entries(regions).map(([region,r])=>({region,fabric:r.fabric,color:r.material.color}))}
}

function draft(pattern){
  if(pattern.kind!=='skirt'&&(pattern.pleats||pattern.block))
    throw new CommandError('Knife pleats require a skirt block.')
  if(pattern.pleats&&pattern.panels.some(panel=>panel.points.length!==6))
    throw new CommandError('Use six points per pleated skirt panel or remove pleats.')
  try{
    return normalizePattern({pins:[],seams:[],...pattern},pattern.kind,true)
  }catch(error){
    // validatePattern only emits static diagnostics such as a crossing outline.
    throw new CommandError(error.message)
  }
}

export function preparePattern(wardrobe,item,args){
  const kind=args.kind??args.pattern?.kind
  if(kind&&args.pattern&&args.pattern.kind!==kind)throw new CommandError('Pattern and block kind must match.')
  if(item&&!args.pattern&&!args.name&&!args.fabric&&!args.color&&!args.regions?.length)
    throw new CommandError('Supply the replacement pattern, a name or fabric changes.')
  const next=block(item,kind)
  const staged=item?{...next,regions:structuredClone(next.regions)}:next
  if(args.name)staged.name=args.name
  if(args.pattern){
    staged.pattern=draft(args.pattern)
    syncRegions(staged)
    if(!Object.hasOwn(staged.regions,staged.region))staged.region='whole'
  }
  const apply=(region,{fabric,color})=>{
    if(fabric)setFabric(staged,region,fabric)
    if(color)editRegion(staged,region,'material','color',color)
  }
  apply('whole',args)
  const seen=new Set()
  for(const entry of args.regions??[]){
    const {region}=entry
    if(!Object.hasOwn(staged.regions,region)||seen.has(region)||!entry.fabric&&!entry.color)
      throw new CommandError('Specify one color or fabric change per existing region.')
    if(region==='whole'&&(args.fabric||args.color||seen.size))
      throw new CommandError('Put the whole fabric and color first, before panel changes.')
    seen.add(region)
    apply(region,entry)
  }
  const proposal=wardrobe?{...wardrobe,items:[...wardrobe.items]}:createWardrobe()
  if(item)proposal.items[proposal.items.indexOf(item)]=staged
  else addGarment(proposal,staged.type,staged)
  try{checkWardrobeSize(proposal)}
  catch{throw new CommandError('Reduce garment textures or layers to fit the wardrobe budget.')}
  return {staged,proposal,...checkPattern(staged)}
}
