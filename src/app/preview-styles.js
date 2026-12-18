import {fillPipelines,previewMode,previewModes,selectPreviewMode} from '../studio/preview-pipelines.js'

export const previewStyles=previewModes.map(m=>[m.id,m.label,m.icon])
export const fillChoices=fillPipelines.map(p=>[p.id,p.label])
export const previewStyle=look=>previewMode(look).id
export const setPreviewStyle=selectPreviewMode

// A fresh preset owns its face rig and appearance. Carry the underlying
// fill renderer through diagnostic modes and isolate each project's edits.
export function copyPreviewStyle(look,source){
  look.shade=previewStyle(source)
  if(source.renderStyle===undefined)delete look.renderStyle
  else look.renderStyle=source.renderStyle
  if(source.pipelineSettings)look.pipelineSettings=structuredClone(source.pipelineSettings)
  else delete look.pipelineSettings
}
