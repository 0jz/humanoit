// Exercise both viewport layouts against a fresh preset, without opening a project.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'

const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1800,height:900},reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
  const url=new URL('editor.html?qa=1&preset=asian&tab=Body&tool=Params',process.env.HUMANOIT_URL||'http://127.0.0.1:5848/')
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:60000})
  await page.waitForFunction(()=>window.humanoit&&!humanoit.loading&&document.documentElement.dataset.ready==='true',null,{timeout:120000})

  const group=name=>page.getByRole('group',{name,exact:true})
  const choose=(root,name)=>root.getByRole('button',{name,exact:true}).click()
  const modes=group('Viewport material'),body=group('Character style')
  const picker=modes.getByRole('combobox',{name:'Preview style'})
  const names=['Realistic','Anime','Clay','Wire','Rig']
  const baseline=await page.evaluateHandle(()=>{
    const {model,s}=humanoit
    return {positions:model.positions.slice(),settings:JSON.stringify([s.pose,s.angles,s.digits,s.targets,s.detail,s.head])}
  })
  const check=async(name,style=name)=>{
    assert.deepEqual(await modes.locator('button[aria-pressed=true]').allTextContents(),[name])
    assert.deepEqual(await body.locator('button[aria-pressed=true]').allTextContents(),[style])
    const actual=await page.evaluate(before=>{
      const {model,s,stage}=humanoit
      return [s.look.shade,s.look.renderStyle,s.look.animeFace,stage.figure.surface.uniforms.animePreview.value,
        before.settings===JSON.stringify([s.pose,s.angles,s.digits,s.targets,s.detail,s.head]),
        before.positions.length===model.positions.length&&before.positions.every((p,i)=>p===model.positions[i])]
    },baseline)
    assert.deepEqual(actual,[name===style?'studio':name.toLowerCase(),style.toLowerCase(),true,name==='Anime',true,true])
  }
  assert.deepEqual(await modes.getByRole('button').allTextContents(),names)
  await choose(modes,'Anime')
  await page.getByLabel('Anime face rig',{exact:true}).check()
  await check('Anime')
  for(const name of ['Clay','Wire','Rig']){
    await choose(modes,name)
    await check(name,'Anime')
  }
  await choose(modes,'Realistic')
  await check('Realistic')
  await choose(body,'Anime')
  await check('Anime')
  await page.evaluate(()=>humanoit.travel(-1))
  await check('Realistic')
  await page.evaluate(()=>humanoit.travel(1))
  await check('Anime')
  for(const width of [1440,1280,1024,390,320]){
    await page.setViewportSize({width,height:900})
    assert(await page.locator('.stage-bottom').evaluate(bar=>bar.scrollWidth<=bar.clientWidth+1))
    if(await picker.isVisible())assert.equal(await picker.inputValue(),'anime-studio')
    else assert.deepEqual(await modes.getByRole('button').allTextContents(),names)
  }
  assert.deepEqual(await picker.locator('option').allTextContents(),names)
  await picker.selectOption({label:'Realistic'})
  await check('Realistic')
  await page.getByRole('button',{name:'References',exact:true}).click()
  await picker.selectOption({label:'Anime'})
  await check('Anime')
  assert.deepEqual(errors,[])
  console.log('Preview styles, body sync, shader state, undo, narrow layout and references passed')
}finally{await browser.close()}
