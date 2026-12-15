import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeProject} from '../../src/app/storage.js'
import {project} from '../../src/app/models.js'
import {restoreTab,copyDigitValue} from '../../src/app/reset.js'
import {identityKey} from '../../src/rig/schema.js'
import {restProfile} from '../../src/extremities/rest-profile.js'
import {motionToeInputs} from '../../src/dynamics/air-toes.js'

test('resting toes survive reload without changing the neutral rig or enabling old projects',()=>{
  const original=normalizeProject(project('asian'))
  const s=structuredClone(original)
  const profile={enabled:true,curl:[2,6,28,32,18],tip:57}
  s.digits.left.relax=profile
  assert.equal(identityKey(s),identityKey(original))
  const copy=normalizeProject(JSON.parse(JSON.stringify(s)))
  assert.deepEqual(copy.digits.left.relax,profile)
  assert.equal(copy.digits.right.relax,undefined)
  copy.look.footDetail={left:{veins:70}}
  restoreTab(copy,original,'Feet','Shape')
  assert.deepEqual(copy.look.footDetail,original.look.footDetail)
  assert.equal(motionToeInputs(copy.digits),undefined)
  assert.equal(restProfile(copy.digits,'left').enabled,false)
})
test('invalid resting profiles are bounded per joint and per side',()=>{
  const s=project('asian')
  s.digits.right.relax={enabled:'yes',curl:[-50,null,100,'10',41],tip:111}
  const result=normalizeProject(s)
  assert.deepEqual(result.digits.right.relax,{enabled:false,curl:[-20,16,42,28,37],tip:100})
})
test('single-side pose reset and copy leave unauthored bends free while preserving manual zero',()=>{
  const digits={left:{relax:{enabled:true},middletoeIp:12},right:{}}
  const key='middletoeIp'
  copyDigitValue(digits,'left',digits,'right',key)
  assert.equal(Object.hasOwn(motionToeInputs(digits).left,key),false)
  digits.right[key]=0
  copyDigitValue(digits,'left',digits,'right',key)
  assert.equal(motionToeInputs(digits).left[key],0)
  digits[key]=12
  copyDigitValue(digits,'left',{left:{}},'left',key)
  assert.equal(motionToeInputs(digits).left[key],0)
})
