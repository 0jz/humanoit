import {commands,state} from './protocol.js'
import {editRegion} from '../clothing/wardrobe.js'

export class CommandError extends Error {}

export function runEditorCommand(ctx,access,name,input){
  if(!Object.hasOwn(commands,name))throw new CommandError('Unknown editor tool.')
  const tool=commands[name],parsed=tool.inputSchema.safeParse(input)
  if(!parsed.success)throw new CommandError('Invalid editor arguments.')
  const busy=!!(ctx.loading||ctx.pending||ctx.comparing||ctx.hairPreview||
    ctx.clothing?.baking||ctx.clothing?.hasDraft()||document.querySelector('dialog[open]'))
  if(!tool.readOnly){
    if(access!=='control')throw new CommandError('Inspect only. Ask the user to enable editor control.')
    if(busy)throw new CommandError('Finish the active dialog, preview, bake or edit first.')
  }
  const {panel,color,garment}=parsed.data
  const hair=()=>ctx.s.engine==='epic'&&['crop','bun','studio'].includes(ctx.s.look.hair)&&ctx.s.look.hairColor||null
  const items=()=>ctx.s.wardrobe?.items??[]
  const target=()=>items().find(item=>item.id===garment)
  switch(name){
    case 'humanoit_open_panel':
      if(panel==='Hair'&&ctx.s.engine!=='epic')throw new CommandError('Hair is unavailable for this character.')
      ctx.switchTab(panel,false,{Body:'Params',Hair:'Hairstyle',Clothing:'Outfit'}[panel])
      if(ctx.tab!==panel)throw new CommandError('Could not open this panel.')
      break
    case 'humanoit_set_hair_color':
      if(!hair())throw new CommandError('Apply a hairstyle before changing its color.')
      ctx.edit(s=>{s.look.hairColor=color},'commit',{panel:true})
      if(hair()!==color)throw new CommandError('The editor rejected this hair color.')
      break
    case 'humanoit_set_garment_color':
      if(!target())throw new CommandError('Unknown garment. Inspect the current outfit again.')
      ctx.edit(()=>editRegion(target(),'whole','material','color',color),'commit',{panel:true})
      if(target().regions.whole.material.color.toLowerCase()!==color.toLowerCase())throw new CommandError('The editor rejected this dye.')
      break
  }
  return state.parse({access,panel:ctx.tab,engine:ctx.s.engine,busy,hairColor:hair(),
    garments:items().map(item=>({id:item.id,color:item.regions.whole.material.color}))})
}
