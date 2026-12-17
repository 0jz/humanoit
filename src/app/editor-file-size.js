import {libraryItems} from '../../services/content-catalog.mjs'
import {characterInstallSize,characterPackages,needsCharacterDecoder} from '../../services/character-catalog.mjs'
import decoder from '../../services/character-grooms/decoder-pins.json' with {type:'json'}
import {managed} from '../../services/package-catalog.mjs'

const extras=[...Object.values(managed),...libraryItems.filter(item=>item.starter)]

// Share the same upper bound between the Companion prompt and the review.
// The decoder varies by platform, and several groups can share one archive.
export function editorFileSize(groups=Object.values(characterPackages),addons=extras,tools=true,selectiveDecoder=true){
  const needsPython=groups.some(item=>item.id!=='maps')
  // Prior Companions prepared the decoder together with Python for every job.
  const needsDecoder=selectiveDecoder?groups.some(item=>needsCharacterDecoder(item.id)):needsPython
  const decoderBytes=tools&&needsDecoder?Math.max(...Object.values(decoder.inputs).map(item=>item.compressed)):0
  const total=characterInstallSize(groups)+decoderBytes+addons.reduce((n,item)=>n+item.bytes,0)
  return {total,needsDecoder,needsPython}
}
