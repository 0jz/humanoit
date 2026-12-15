import test from 'node:test'
import assert from 'node:assert/strict'
import {rig} from '../../scripts/qa/shape.mjs'
import {stateFor} from '../../src/app/runtime.js'
import {calculate} from '../../src/app/models.js'
import {torsoPreview} from '../../src/epic/torso.js'

const body=await rig()

test('a body fit measures the combined torso surface once, after both sculpt regions',t=>{
  const project=stateFor('asian','epic')
  project.targets[4]=70
  const measure=t.mock.method(body.native,'measure')
  const m=calculate(body,project)
  assert.equal(measure.mock.callCount(),1)
  const [cm]=measure.mock.calls[0].arguments
  assert.deepEqual(cm,m.restPositions.map(v=>v*100))
  assert.ok(m.rest.gluteCages&&m.rest.breastCages)
  assert.deepEqual(m.values,measure.mock.calls[0].result.values)
})

test('drag samples reuse settled tissue, then release resolves the exact final body without another pin solve',()=>{
  const s=stateFor('asian','epic'),measurementPreview={fixedSculpt:true}
  s.targets[4]=65
  const first=calculate(body,s,{measurementPreview})
  s.targets[4]=73
  const last=calculate(body,s,{measurementPreview,continueFit:true})
  assert.ok(last.values[4]>first.values[4]+1)
  assert.ok(last.rest.breastCages===first.rest.breastCages)
  assert.ok(last.rest.gluteCages===first.rest.gluteCages)
  const positions=last.positions.slice(),revision=body.native.revision
  const final=calculate(body,s,{continueFit:true})
  assert.equal(body.native.revision,revision)
  assert.ok(final.rest.gluteCages!==last.rest.gluteCages)
  assert.deepEqual(final.raw,last.raw)
  let max=0
  for(let i=0;i<positions.length;i++)max=Math.max(max,Math.abs(final.positions[i]-positions[i]))
  assert.ok(max<.002,'large preview jump on release: '+max)
  s.solved=Array.from(final.raw)
  const frozen=final.positions.slice(),reopened=calculate(body,s)
  assert.deepEqual(reopened.positions,frozen)
  assert.deepEqual(reopened.values,final.values)
})

test('local edits follow the posed body without solving pins or accumulating displacement',t=>{
  const measure=t.mock.method(body.native,'measure')
  for(const [region,pose] of [['breasts','relaxed'],['glutes','relaxed'],['breasts','squat'],['glutes','squat']]){
    const s=stateFor('asian','epic')
    s.pose=pose
    const model=calculate(body,s),before=model.positions.slice(),start=s.detail[region]
    const count=measure.mock.callCount(),revision=body.native.revision
    const preview=torsoPreview(body,model,before,region,start)
    const settings={...start,left:{...start.left,size:40},physics:{...start.physics,support:80}}
    const first=preview(settings).positions.slice()
    assert.notDeepEqual(first,before)
    assert.deepEqual(preview(start).positions,before)
    assert.deepEqual(preview(settings).positions,first)
    assert.deepEqual(model.positions,before)
    assert.equal(body.native.revision,revision)
    assert.equal(measure.mock.callCount(),count)
    s.detail[region]=settings
    const final=calculate(body,s)
    const max=first.reduce((d,x,i)=>Math.max(d,Math.abs(x-final.positions[i])),0)
    assert.ok(max<.0005,`${region} in ${pose} moved ${1000*max} mm on release`)
  }
})
