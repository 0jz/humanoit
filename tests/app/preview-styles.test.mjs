import assert from 'node:assert/strict'
import {test} from 'node:test'
import {copyPreviewStyle,previewStyle,previewStyles,setPreviewStyle} from '../../src/app/preview-styles.js'

test('old projects open in Realistic and every named viewport mode round trips',()=>{
  const look={shade:'studio'}
  assert.equal(previewStyle(look),'studio')
  assert.deepEqual(previewStyles.map(([,label])=>label),['Realistic','Anime','Clay','Wire','Rig'])
  for(const [id] of previewStyles){
    setPreviewStyle(look,id)
    assert.equal(previewStyle(look),id)
    assert.equal(previewStyles.filter(([key])=>key===id).length,1)
  }
})

test('inspection modes preserve the style chosen in Body and its face rig setting',()=>{
  const look={shade:'studio',renderStyle:'anime',animeFace:true,skin:'#cf8546',clothing:true}
  const original=structuredClone(look)
  assert.equal(previewStyle(look),'anime-studio')
  for(const shade of ['clay','wire','rig']){
    setPreviewStyle(look,shade)
    assert.deepEqual(look,{...original,shade})
    assert.equal(previewStyle(look),shade)
  }
  setPreviewStyle(look,'studio')
  assert.deepEqual(look,{...original,renderStyle:'realistic'})
  setPreviewStyle(look,'anime-studio')
  assert.deepEqual(look,original)
})

test('fresh presets inherit the selected preview and independent settings while keeping their own character',()=>{
  const source={shade:'studio',renderStyle:'anime',animeFace:true,skin:'#cc8844',light:'sand',
    clothing:false,calibrateDrawings:false,sideArmPose:true,pipelineSettings:{anime:{ink:79,azimuth:-60},wire:{opacity:25}}}
  const preset={shade:'clay',renderStyle:'realistic',animeFace:false,skin:'#facb71',light:'daylight',clothing:true}
  for(const id of ['anime-studio','clay','wire','rig','studio']){
    setPreviewStyle(source,id)
    const next={...preset}
    copyPreviewStyle(next,source)
    assert.equal(previewStyle(next),id)
    assert.deepEqual(next,{...preset,shade:source.shade,renderStyle:source.renderStyle,pipelineSettings:source.pipelineSettings})
    next.pipelineSettings.anime.ink=0
    assert.equal(source.pipelineSettings.anime.ink,79)
  }
})

test('a legacy Realistic preview clears preset-specific style overrides and retains implicit defaults',()=>{
  const next={shade:'wire',renderStyle:'anime',animeFace:true,pipelineSettings:{anime:{ink:44}}}
  copyPreviewStyle(next,{shade:'studio'})
  assert.equal(previewStyle(next),'studio')
  assert.deepEqual(next,{shade:'studio',animeFace:true})
})
