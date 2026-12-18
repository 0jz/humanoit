// New browser profile, synthetic reference, and a sparse arm/finger override.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {viewportControls} from './material-mode.mjs'

const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1800,height:990},reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const url=new URL('editor.html?qa=1&preset=asian&tab=Body&tool=Params&motion=off',process.env.HUMANOIT_URL||'http://127.0.0.1:5848/')
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:60000})
  await page.waitForFunction(()=>window.humanoit&&!humanoit.loading&&document.documentElement.dataset.ready==='true',null,{timeout:120000})
  const matches=await page.evaluate(async()=>{
    const {saveAsset}=await import('/src/app/storage.js')
    const {createReferenceArmPoser}=await import('/src/app/reference-arm-pose.js')
    const {animeGuidePass}=await import('/src/studio/anime-lighting.js')
    const ctx=humanoit
    const png=await new Promise(resolve=>document.createElement('canvas').toBlob(resolve))
    const item=await saveAsset(await png.arrayBuffer(),'Synthetic.png')
    const armPose={angles:{upperarm_l:[2,-9,4],hand_l:[12,6,-4]},digits:{indexPip:21}}
    ctx.edit(s=>{
      Object.assign(s.look,{renderStyle:'anime',animeFace:true,shade:'studio',clothing:false})
      s.attachments.referenceSide={...item,armPose,height:1.6,x:0,y:0,flip:false}
      s.pose='relaxed'
      s.angles.hand_l=[10,3,0]
      s.digits.palmWidth=3
    })
    const {s,model}=ctx,keys=['positions','joints','normals','skinMatrices']
    const base=keys.map(k=>model[k].slice())
    const alternate=createReferenceArmPoser(ctx.body)(s,model)
    const equal=(x,y)=>x.length===y.length&&x.every((n,i)=>n===y[i])
    const preserved=keys.every((k,i)=>equal(base[i],model[k]))
    // Compare against a full evaluation, then restore the live solver's buffers.
    const expected=ctx.fitIdentity(false,{...s,angles:{...s.angles,...armPose.angles},digits:{...s.digits,...armPose.digits}})
    const identical=keys.every(k=>equal(expected[k],alternate[k]))
    const pass=animeGuidePass(ctx.body),sideGuide=new Float32Array(ctx.body.vertexCount*4)
    pass(expected.positions,expected.normals,sideGuide)
    ctx.draw()
    const sharedGuide=ctx.stage.figure.geometry.attributes.animeGuide.array.slice()
    if(!sideGuide.some((v,i)=>Math.abs(v-sharedGuide[i])>.001))throw Error('The fixture must change the arm shading')
    function checkGuide(mesh,expected){
      const {attributes,userData:{toWelded,contactLayout}}=mesh.geometry
      const actual=attributes.animeGuide.array,count=contactLayout?.base??attributes.position.count
      for(let i=0;i<count;i++){
        const v=toWelded?toWelded[i]:i
        for(let c=0;c<4;c++)if(!(Math.abs(actual[4*i+c]-expected[4*v+c])<=1e-6))
          throw Error('Incorrect '+mesh.name+' shading at vertex '+i+' channel '+c)
      }
    }
    await ctx.dom.references.openOrClose()
    window.checkArm=()=>{
      const view=angle=>ctx.dom.references.surface(document.querySelector('.ref-model[data-angle='+angle+']'))
      const side=view('Side').mesh
      const main=ctx.stage.figure.mesh
      const version=side?.geometry.attributes.position.version
      const guideVersion=side?.geometry.attributes.animeGuide.version
      const original=main.geometry,shadow=ctx.stage.light.activeKey.shadow
      ctx.stage.render()
      if(ctx.stage.pipeline.id==='anime'){
        checkGuide(main,sharedGuide)
        if(side){
          checkGuide(side,sideGuide)
          if(original.attributes.animeGuide.array===side.geometry.attributes.animeGuide.array)throw Error('Shared guide buffer')
        }
      }
      return {side:!!side,different:!!side&&side.geometry.attributes.position.array.some((n,i)=>Math.abs(n-original.attributes.position.array[i])>.001),
        shared:!view('Front').mesh&&!view('Back').mesh&&main.geometry===original&&ctx.stage.light.activeKey.shadow===shadow,
        preserved:keys.every((k,i)=>equal(base[i],ctx.model[k])),cached:side===view('Side').mesh&&version===side?.geometry.attributes.position.version&&
          guideVersion===side?.geometry.attributes.animeGuide.version}
    }
    return {preserved,identical}
  })
  assert.deepEqual(matches,{preserved:true,identical:true})
  const check=async side=>assert.deepEqual(await page.evaluate(()=>checkArm()),{side,different:side,shared:true,preserved:true,cached:true})
  const toggle=page.locator('.ref-arm-pose')
  await check(true)
  assert.equal(await toggle.textContent(),'Side arm pose')
  await toggle.click()
  await check(false)
  assert.equal(await toggle.textContent(),'Shared pose')
  assert.equal(await page.evaluate(()=>humanoit.s.look.sideArmPose),false)
  await page.evaluate(()=>humanoit.travel(-1));await check(true)
  await page.evaluate(()=>humanoit.travel(1));await check(false)
  await toggle.click()
  await page.evaluate(()=>humanoit.switchTab('Pose',true,'Skeleton'));await check(false)
  assert(await toggle.isDisabled())
  await page.evaluate(()=>humanoit.switchTab('Body',true,'Params'));await check(true)
  // Force a UV-split surface, then return from a diagnostic without
  // changing the neck cut or recreating the Side mesh.
  await page.evaluate(async()=>{
    const {newSlotSet}=await import('/src/studio/material-slots.js')
    humanoit.edit(s=>Object.assign(s.look,{animeFace:false,creatorMaterials:{...newSlotSet(),enabled:true,inherit:true}}))
    if(!humanoit.stage.figure.mesh.geometry.attributes.uv)throw Error('Expected UV seams')
  })
  await check(true)
  const {selectMode,selectFill}=viewportControls(page)
  for(const mode of ['Rig','Wireframe','Clay','Full']){
    await selectMode(mode)
    await check(true)
  }
  const type=page.getByLabel('Reference type',{exact:true})
  const calibration=page.getByRole('button',{name:'Calibrate drawing views',exact:true})
  assert.equal(await type.inputValue(),'drawings')
  await selectFill('Realistic');await check(true)
  await type.selectOption('photos');await check(false)
  assert(await calibration.isHidden())
  await type.selectOption('drawings');await check(true)
  await calibration.click()
  assert.equal(await page.evaluate(()=>humanoit.s.look.calibrateDrawings),false)
  await calibration.click()
  await selectFill('Anime');await check(true)
  await page.setViewportSize({width:320,height:640})
  await toggle.click();await check(false)
  await toggle.click();await check(true)
  assert.deepEqual(errors,[])
  console.log('Side arm pose matches full evaluation and stays isolated through editing, undo and preview changes')
}finally{await browser.close()}
