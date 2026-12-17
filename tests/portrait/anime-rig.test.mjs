import test from 'node:test'
import assert from 'node:assert/strict'
import {animeChannels,createAnimeRig} from '../../src/portrait/anime.js'

test('the illustrated rig reads asymmetric Creator channels and centres unprovided controls',()=>{
  const controls={
    eyeBlinkR:.9,eyeSquintInnerR:.5,eyeLookLeftR:.5,eyeLookLeftL:1,eyeLookDownR:.5,
    browRaiseInL:.2,browRaiseOuterL:.4,mouthCornerPullR:.8,mouthFunnelUL:.6,jawOpen:.5
  }
  assert.deepEqual(animeChannels(Object.keys(controls),Object.values(controls)),{
    blinkLeft:0,blinkRight:1,browLeft:.4,browRight:0,lookX:.75,lookY:-.25,
    smile:.4,pucker:.3,jawOpen:.5
  })
})

test('speech and smiling animate the mouth without rebuilding it, then reset exactly',()=>{
  const rig=createAnimeRig(),mouth=rig.group.getObjectByName('Anime articulation').children[0]
  const {position}=mouth.geometry.attributes,initial=position.array.slice()
  rig.update({smile:1})
  assert.notDeepEqual(position.array,initial)
  const smile=position.array.slice()
  rig.update({smile:1,jawOpen:1,pucker:.6})
  assert.notDeepEqual(position.array,smile)
  assert.equal(mouth.geometry.attributes.position,position)
  assert.ok(position.array.every(Number.isFinite))
  rig.update({})
  assert.deepEqual(position.array,initial)
  rig.dispose()
})
