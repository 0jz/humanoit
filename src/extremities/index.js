export {digitControls,digitPresets} from './controls.js'
import {createFolds} from './folds.js'
import {digitAngles} from './angles.js'
import {createDigitSculpt} from './sculpt.js'
import {createNailMask} from './nails.js'

export function createExtremities(data){
  let nails
  return {
    angles:digitAngles,
    sculpt:createDigitSculpt(data),
    finish:createFolds(data),
    get nailMask(){return nails??=createNailMask(data)}
  }
}
