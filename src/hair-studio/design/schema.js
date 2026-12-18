import {z} from 'zod'

export const families=['bob','straight','layers','waves','curls','crop','ponytail','bun','braid']
const color=z.string().regex(/^#[a-fA-F0-9]{6}$/)
const mm=z.number().min(-850).max(850)
const title=z.string().min(1).max(64).regex(/^[^\x00-\x1f\x7f]+$/)
const row=z.tuple([mm,mm,mm]).refine(([,a,b])=>b>a)
const path=z.strictObject({
  variation:z.number().min(0).max(1).optional(),
  name:title,points:z.array(z.tuple([mm,mm,mm])).min(2).max(64),
  width:z.number().min(1).max(100),depth:z.number().min(1).max(60),
  weight:z.number().min(.01).max(1000).optional(),rootLength:z.number().min(0).max(120).optional(),
  stagger:z.number().min(0).max(40).optional(),tint:z.number().min(0).max(1).optional(),pin:z.number().min(0).max(1).optional()
})
export const designSchema=z.strictObject({
  family:z.enum(families),name:title.optional(),seed:z.int().min(0).max(4294967295).optional(),
  variation:z.number().min(0).max(1).optional(),
  part:z.number().min(-48).max(48).optional().describe('Part X in mm, positive to viewer right.'),
  fringe:z.enum(['open','curtain','wispy','blunt']).optional(),
  tuck:z.enum(['none','left','right','both']).optional().describe('Ear exposed in the front image.'),
  ends:z.tuple([mm,mm]).optional().describe('Left/right tip heights in mm, negative below scalp center.'),
  backEnd:mm.optional(),lift:z.number().min(0).max(40).optional(),
  wave:z.number().min(0).max(32).optional(),period:z.number().min(55).max(300).optional(),
  spread:z.number().min(-12).max(40).optional(),forward:z.number().min(-40).max(50).optional(),
  color:color.optional(),rootColor:color.optional(),accent:color.optional(),
  rootLength:z.number().min(0).max(100).optional(),gloss:z.number().min(0).max(100).optional(),
  front:z.array(row).max(32).optional().describe('Rows of [height, left X, right X] in scalp-relative mm.'),
  profile:z.array(row).max(32).optional().describe('Rows of [height, back Z, front Z] in mm, positive toward nose.'),
  cheek:z.number().min(-15).max(18).optional().describe('Face-frame clearance at cheek level in mm.'),
  opening:z.number().min(-15).max(26).optional(),turnIn:z.number().min(-16).max(36).optional(),
  tipFullness:z.number().min(0).max(100).optional(),width:z.number().min(30).max(210).optional(),
  strandDepth:z.number().min(0).max(100).optional(),frizz:z.number().min(0).max(100).optional(),
  locks:z.array(path).max(128).optional().describe('Extra or replacement named 3D paths in mm. Explicit paths stay fixed.'),
  omit:z.array(title).max(128).optional()
})
