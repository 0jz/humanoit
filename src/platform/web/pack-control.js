// Call only while holding the workspace lock. An update may be waiting on
// the very tab opening the editor. sw.ready can still refer to the previous
// catalog, and both versions use the same script URL.
export async function controlPack(){
  const sw=navigator.serviceWorker
  const worker=new URL('/pack-worker.js',location.origin)
  const registration=await sw.register(worker,{type:'module',updateViaCache:'none'}).catch(error=>{
    throw error?.name==='SecurityError'?Error('Allow JavaScript and site data for this address in your browser settings, then try again.'):error
  })
  // Registering the same URL may return the current registration before
  // its background update check starts. Wait for the check explicitly.
  if(!registration.installing&&!registration.waiting)await registration.update()
  const target=registration.installing??registration.waiting??registration.active
  if(target?.scriptURL!==worker.href)throw Error('Unexpected service worker. Use a dedicated editor origin.')
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>finish(Error('The browser could not start the local file service. Reload to retry.')),12000)
    function finish(error){
      clearTimeout(timer)
      target.removeEventListener('statechange',check)
      sw.removeEventListener('controllerchange',check)
      if(error)reject(error)
      else resolve()
    }
    function check(){
      if(target.state==='redundant')return finish(Error('The local file service changed. Reload to retry.'))
      if(target.state==='installed')target.postMessage('humanoit-activate-pack')
      if(target.state==='activated'&&sw.controller===target)finish()
    }
    target.addEventListener('statechange',check)
    sw.addEventListener('controllerchange',check)
    check()
  })
}
