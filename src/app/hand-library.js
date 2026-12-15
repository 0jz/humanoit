import {starter} from '../content/starter.js'
import {applyHands,captureHands,sameHands} from '../extremities/hand-presets.js'
import {deleteHands,listHands,renameHands,saveHands} from '../platform/hand-library.js'
import {digitLibrary} from './digit-library.js'
import {handThumbnail} from './hand-thumbnail.js'
import {attr,h,icon} from './ui.js'

export function handLibrary(ctx){
  const library=digitLibrary(ctx,'hand',{
    items:starter.hands,capture:captureHands,same:sameHands,apply:applyHands,thumbnail:handThumbnail,
    list:listHands,save:saveHands,rename:renameHands,remove:deleteHands
  })
  const open=attr(h('a','hand-study',icon('ExternalLink',13),'Open crossed hands study'),{
    href:'?preset=asian&study=crossed-hands&tab=Hands&tool=Shape&motion=off',target:'_blank',rel:'noopener',
    title:'Open the paired pose and close-up lighting as a new draft in a separate tab'
  })
  library.append(open)
  return library
}
