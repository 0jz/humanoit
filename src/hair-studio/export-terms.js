import {confirmExport} from '../app/download.js'
import {createExportNotice,epicExportNotice} from '../epic/export-terms.js'
import {isEpicGroom} from './epic-grooms.js'

const researchNotice=[
  'Portrait hair generated with SAFE-Hair. Internal noncommercial research only.',
  'Fitted strands may retain source data. Do not redistribute USC-HairSalon data or templates.',
  'USC-HairSalon · Liwen Hu, Chongyang Ma, Linjie Luo and Hao Li',
  'Single-View Hair Modeling Using a Hairstyle Database (2015)',
  'https://huliwenkidkid.github.io/liwenhu.github.io/',
  'https://huggingface.co/WANGAndyYucheng/SAFE-Hair',
  'https://huggingface.co/jonathandinu/face-parsing#license-and-citation'
].join('\n')

const confirmResearch=createExportNotice('humanoit.export.safe-hair.v1','Portrait hair terms',`
  <p>This hairstyle uses SAFE-Hair. Its <a href="./licenses/SAFE-Hair.txt" target="_blank" rel="noopener">model and reference data terms</a>
  limit use to internal, noncommercial research.</p>
  <p>Fitted strands can retain source data. Do not redistribute USC-HairSalon data or the reference template.</p>
  <p>By selecting “I agree and download”, I agree to these terms for this and subsequent portrait hair exports in this tab.</p>`)

function sourceTerms(groom,asset){
  if(!groom)return
  if(isEpicGroom(groom.cut))return {confirm:confirmExport,notice:epicExportNotice.join('\n').trim()}
  if(groom.cut==='custom'&&(groom.strandOnly||asset?.strandOnly||asset?.follicleIds))
    return {confirm:confirmResearch,notice:researchNotice}
}

export async function confirmHairExport(groom,asset){
  return sourceTerms(groom,asset)?.confirm()??true
}

export function includeHairNotice(files,groom,asset){
  const notice=sourceTerms(groom,asset)?.notice
  if(notice)files['TERMS.txt']=new TextEncoder().encode(notice)
}
