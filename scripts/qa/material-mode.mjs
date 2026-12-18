// New profiles can open in plain sculpt mode. Exercise the real viewport
// selector before comparing iris, skin, lash or makeup pixels.
export async function studio(page){
  const mode=page.getByRole('group',{name:'Viewport material',exact:true})
  const studio=mode.locator('[data-id=studio]')
  if(await studio.getAttribute('aria-pressed')!=='true'){
    if(await studio.isVisible())await studio.click()
    else await mode.getByLabel('Preview style').selectOption('studio')
  }
  await page.waitForFunction(()=>(forma.viewportShade??forma.s.look.shade)==='studio'&&!forma.loading)
}
