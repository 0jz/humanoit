import {z} from 'zod'

const id=z.string().regex(/^[A-Za-z0-9_-]{1,80}$/)
const version=z.uuidv4()
const region=z.string().min(1).max(80)
const color=z.string().regex(/^#[0-9a-f]{6}$/i)
const value=z.union([z.number(),z.boolean(),color])
const change=z.strictObject({group:z.enum(['fit','material']),key:id,value})
const control=change.extend({min:z.number().optional(),max:z.number().optional(),unit:z.string().max(16).optional()})
const layer=z.strictObject({
  id,type:id,visible:z.boolean(),color,regions:z.array(region).max(256),
  preset:id.optional(),fitStatus:z.string().max(80).optional()
})
const outfit=z.strictObject({version,clothing:z.boolean(),layers:z.array(layer).max(32)})
const details=z.strictObject({id,region,controls:z.array(control).max(256)})
const preset=z.strictObject({id,type:id,name:z.string().max(80)})
const kind=z.enum(['shirt','skirt','dress','custom'])
const unit=z.number().min(0).max(1)
const mm=z.number().min(-50000).max(50000)
const point=z.strictObject({x:mm,y:mm})
const corner=point.extend({
  cx:mm.optional(),cy:mm.optional(),pin:z.boolean().optional(),
  elastic:z.strictObject({enabled:z.boolean(),ratio:z.number().min(.1).max(2).optional(),strength:unit.optional()}).optional()
})
const offset=z.number().min(-5000).max(5000).optional()
const panel=z.strictObject({
  id:region,name:z.string().max(96).optional(),placement:z.enum(['front','back']).optional(),
  points:z.array(corner).min(3).max(256),grain:z.number().min(-360).max(360).optional(),
  offsetX:offset,offsetY:offset,offsetZ:offset,rotation:offset,layout:point.optional()
})
const span=z.strictObject({panel:region,edge:z.number().int().min(0).max(255),start:unit.optional(),end:unit.optional()})
const seam=z.strictObject({a:span,b:span,strength:unit.optional(),tear:z.number().min(1).max(10).optional()})
const pleats=z.strictObject({
  count:z.number().int().min(8).max(32).multipleOf(2),depth:z.number().min(3).max(45),
  press:z.number().min(0).max(100),stitch:z.number().min(0).max(250),hem:z.number().min(0).max(60)
})
const pattern=z.strictObject({
  kind,panels:z.array(panel).min(1).max(64),spacing:z.number().min(5).max(100).optional(),
  seams:z.array(seam).max(1024).optional(),pins:z.array(point.extend({panel:region})).max(4096).optional(),
  block:z.literal('knife').optional(),pleats:pleats.optional()
})
const fabric=z.enum(['wool','woven','jersey','denim','satin','velvet','leather','lace','rib','hosiery','silk'])
const dye=z.strictObject({region,fabric:fabric.optional(),color:color.optional()})
const garmentName=z.string().trim().min(1).max(80)

export const commands={
  humanoit_read_pattern:{
    description:'Read a native sewing block by kind or an existing project layer by id. Use one only. Returns drafting coordinates, seams, pins and fabric choices without texture data. Requires control and, for existing layers, project files access.',
    inputSchema:z.strictObject({kind:kind.optional(),id:id.optional()}),
    outputSchema:z.strictObject({version,id:id.optional(),name:garmentName,pattern,
      fabrics:z.array(fabric),regions:z.array(z.strictObject({region,fabric,color})).max(65)}),readOnly:true
  },
  humanoit_set_pattern:{
    description:'Create an editable sewn layer from kind or a complete pattern, or update a layer by id in one undoable edit. Get version and a starting block from humanoit_read_pattern. Draft in mm with Y down. Outgoing edges own pin, elastic and quadratic control. Seam edge indices start at 0, spans are directed 0–1. Whole fabric resets finishes before region overrides. Preview validates the mesh without editing. Requires control and, with id, project files access.',
    inputSchema:z.strictObject({version,id:id.optional(),kind:kind.optional(),name:garmentName.optional(),
      pattern:pattern.optional(),fabric:fabric.optional(),color:color.optional(),regions:z.array(dye).max(65).optional(),
      preview:z.boolean().default(false)}),
    outputSchema:z.strictObject({version,id:id.optional(),applied:z.boolean(),vertices:z.number().int(),triangles:z.number().int()})
  },
  humanoit_list_outfit:{
    description:'List included Clothing Library presets and current layers, outermost first. Optionally pass a worn id and region for editable fit and material controls. Returns the version required by outfit edits. Requires control.',
    inputSchema:z.strictObject({id:id.optional(),region:region.optional()}),
    outputSchema:outfit.extend({presets:z.array(preset).max(256),details:details.optional()}),readOnly:true
  },
  humanoit_wear_garment:{
    description:'Add one included preset to the outfit as a new layer. Conflicting alternatives may be hidden. Requires control. Undoable.',
    inputSchema:z.strictObject({version,preset:id}),
    outputSchema:outfit.extend({added:id})
  },
  humanoit_adjust_garment:{
    description:'Adjust a worn layer in one undoable edit. Use controls from humanoit_list_outfit. Whole material changes apply across regions. Set visible to hide or show, or index to reorder (0 outermost). Requires control.',
    inputSchema:z.strictObject({version,id,region:region.default('whole'),changes:z.array(change).max(64).default([]),
      visible:z.boolean().optional(),index:z.number().int().min(0).max(31).optional()}),
    outputSchema:outfit.extend({details})
  },
  humanoit_remove_garment:{
    description:'Remove one authorized worn layer from the current project by instance id. Does not delete library items. Undoable. Requires control.',
    inputSchema:z.strictObject({version,id}),outputSchema:outfit
  }
}
