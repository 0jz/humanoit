import {activePipeline,pipelines,selectPipeline} from '../studio/preview-pipelines.js'

export const previewStyles=pipelines.map(p=>[p.value,p.label,p.icon])
export const characterStyles=pipelines.filter(p=>p.style).map(p=>[p.style,p.label])
export const previewStyle=look=>activePipeline(look).value
export const setPreviewStyle=selectPipeline

// A fresh preset owns its face rig and appearance. Carry the underlying
// character style through diagnostic modes and isolate each project's edits.
export function copyPreviewStyle(look,source){
  look.shade=activePipeline(source).shade
  if(source.renderStyle===undefined)delete look.renderStyle
  else look.renderStyle=source.renderStyle
  if(source.pipelineSettings)look.pipelineSettings=structuredClone(source.pipelineSettings)
  else delete look.pipelineSettings
}
