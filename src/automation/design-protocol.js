import {z} from 'zod'
import {designSchema} from '../hair-studio/design/schema.js'

const token=z.uuidv4()
const groups=z.array(z.string().max(64)).max(128)
const delta=z.number().nullable()
const report=z.strictObject({meanMm:z.number(),uncovered:z.int(),rows:z.array(z.tuple([z.number(),delta,delta]))})
const fit=z.strictObject({before:report,after:report})
const applied=z.strictObject({revision:token,groups,researchOnly:z.boolean(),visible:z.boolean()})
const limit=(min,max)=>z.number().min(min).max(max)
export const commands={
  humanoit_design_hair:{
    description:'Propose a new editable cut from a design, no project edit. Read humanoit://hair first. Use scalp-relative mm from approved portraits. Returns a single-use proposal, lock names and estimated signed edge errors before settling. No row means unmeasured. After settling check both edges on each side for extra bends. Use cheek for face clearance. Requires project access.',
    inputSchema:z.strictObject({design:designSchema}),
    outputSchema:z.strictObject({proposal:token,groups,front:fit,profile:fit,warnings:z.array(z.string()),curls:z.strictObject({changed:z.int(),limited:z.int()}),researchOnly:z.literal(true)}),readOnly:true
  },
  humanoit_apply_hair_design:{
    description:'Replace active hair using the last proposal, preserving headwear. Checkpoint first. Research-only strand terms. Undoable. Capture both views after settling. Requires project access.',
    inputSchema:z.strictObject({proposal:token}),outputSchema:applied
  },
  humanoit_fit_hair_groups:{
    description:'Reshape applied strands in one edit using revision from apply or fit. Exact group names or omit groups for all. Width, lower, depth and crests are percentages. Other adjustments are mm. Positive drop extends ends. Requires project access.',
    inputSchema:z.strictObject({revision:token,groups:groups.optional(),adjust:z.strictObject({
      width:limit(-35,55),lower:limit(-45,65),depth:limit(-35,60),crests:limit(-45,55),
      crown:limit(-30,45),front:limit(-25,35),drop:limit(-80,160),forward:limit(-100,100),part:limit(-18,25)
    }).partial()}),outputSchema:applied
  }
}
