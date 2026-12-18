import test from 'node:test'
import assert from 'node:assert/strict'
import {pipelines,activePipeline,selectPipeline,pipelineValues,resolvePipeline,
  checkPipelines,setPipelineValues} from '../../src/studio/preview-pipelines.js'
import {previewStyles,characterStyles} from '../../src/app/preview-styles.js'
import {project} from '../../src/app/models.js'
import {normalizeProject,bundle,readProject} from '../../src/app/storage.js'

test('the picker and character switches are derived from the same validated pipeline definitions',()=>{
  assert.deepEqual(previewStyles,pipelines.map(p=>[p.value,p.label,p.icon]))
  assert.deepEqual(characterStyles,pipelines.filter(p=>p.shade==='studio').map(p=>[p.id,p.label]))
  for(const key of ['id','label','value'])assert.equal(new Set(pipelines.map(p=>p[key])).size,pipelines.length)
  for(const p of pipelines){
    assert(p.fields.length&&p.description)
    const look={},defaults=pipelineValues(p)
    assert.equal(Object.keys(defaults).length,p.fields.length)
    selectPipeline(look,p.value)
    assert.equal(activePipeline(look),p)
    setPipelineValues(look,p,defaults)
    assert.equal(look.pipelineSettings,undefined)
    const result=resolvePipeline(look)
    assert.equal(result.id,p.id)
    assert.deepEqual(result.settings,defaults)
    assert.equal(result.look.shade,p.shade)
  }
})

test('a material-only draft leaves authored light levels, rig data and saved values alone',()=>{
  const look={shade:'studio',light:'sand',exposure:.3,keyPower:85,fillPower:38,edgePower:50,
    ambientPower:61,rimPower:123,rimIndependent:true,animeFace:true,pipelineSettings:{anime:{ink:69}}}
  const original=structuredClone(look),settings={...pipelineValues(activePipeline(look)),exposure:-.5,key:125,edge:60,ambient:50}
  const frame=resolvePipeline(look,{id:'realistic',settings})
  assert.equal(frame.look.exposure,-.2)
  assert.equal(frame.look.keyPower,106.25)
  assert.equal(frame.look.fillPower,38)
  assert.equal(frame.look.edgePower,30)
  assert.equal(frame.look.rimPower,73.8)
  assert.equal(frame.look.ambientPower,30.5)
  assert.deepEqual(look,original)
  selectPipeline(look,'anime-studio')
  const next=resolvePipeline(look,{id:'realistic',settings})
  assert.equal(next.look.keyPower,85)
  assert.equal(next.look.animeShading.ink,69)
  assert.equal(next.look.animeFace,true)
  selectPipeline(look,'wire')
  assert.equal(resolvePipeline(look).look.animeShading,undefined)
  selectPipeline(look,'studio')
  assert.equal(resolvePipeline(look).look.exposure,.3)
})

test('nondefault controls for all modes survive a real project archive and reset independently',async()=>{
  const s=project('asian')
  s.look.pipelineSettings={anime:{ink:0,warmth:99,bands:92,faceLight:45,detailInk:55,azimuth:-32,elevation:51},realistic:{exposure:1.05},wire:{color:'#F89830',xray:true},
    clay:{tint:'#C9D4BE',roughness:70},rig:{width:80,joints:190,fingers:false}}
  selectPipeline(s.look,'clay')
  const loaded=await readProject(await bundle(s))
  assert.deepEqual(loaded.look.pipelineSettings,s.look.pipelineSettings)
  assert.equal(resolvePipeline(loaded.look).look.clayShading.roughness,70)
  for(const p of pipelines){
    const expected=structuredClone(loaded.look.pipelineSettings)
    delete expected[p.id]
    setPipelineValues(loaded.look,p,pipelineValues(p))
    assert.deepEqual(loaded.look.pipelineSettings??{},expected)
  }
  assert(!Object.hasOwn(loaded.look,'pipelineSettings'))
})

test('older fields migrate safely and animation and camera preferences remain intact',()=>{
  const look={shade:'studio',renderStyle:'anime',animeShading:{shadow:87,ink:50},animeFace:true,calibrateDrawings:false}
  checkPipelines(look)
  assert.deepEqual(look,{shade:'studio',renderStyle:'anime',pipelineSettings:{anime:{shadow:87}},animeFace:true,calibrateDrawings:false})
  checkPipelines(look)
  assert.equal(resolvePipeline(look).look.animeShading.shadow,87)
  const old={shade:'old',renderStyle:'gone'}
  checkPipelines(old)
  assert.deepEqual(old,{shade:'studio',renderStyle:'realistic'})
  selectPipeline(old,'not-a-mode')
  assert.equal(activePipeline(old).id,'realistic')
})

test('reject invalid saved pipeline fields before they reach WebGL or SVG',()=>{
  const state=project('asian')
  for(const data of [[],null,true,{wire:null},{bad:{}},{clay:{tint:'url(bad)'}},{wire:{xray:0}},
    {anime:{shadow:'10'}},{rig:{joints:0}},{rig:{width:NaN}},{realistic:{exposure:2.1}},
    {wire:{opacity:-1}},{rig:{width:'100" onclick="x'}},{anime:{unknown:1}},{anime:{ink:101}}]){
    assert.throws(()=>normalizeProject({...state,look:{...state.look,pipelineSettings:data}}),/Invalid|Unknown/)
  }
})
