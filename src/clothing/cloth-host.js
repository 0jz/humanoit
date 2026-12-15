import {companionBackend,companionEnabled} from '../platform/companion.js'
import {web} from '../platform/host.js'

export const garmentURL='/api/clothing/nedo/garment'
export const supportedBackend=backend=>backend==='metal'||backend==='cuda'||backend==='cpu'
export const canAutoFit=item=>!web||companionEnabled(item.pattern?'garment':'cloth')

// Reading a cached solve must never start a device probe. Web pairing
// supplies a last-known backend to both realms. The local Vite service
// reports it on the solve itself, so pass that hint to new workers too.
const pref='humanoit.dev.garmentBackend'
let localBackend
export function garmentBackend(){
  if(web)return companionBackend('garment')
  if(localBackend===undefined){
    localBackend=null
    try{
      const saved=globalThis.localStorage?.getItem(pref)
      if(supportedBackend(saved))localBackend=saved
    }catch{}
  }
  return localBackend
}

export function rememberBackend(backend){
  if(web||!supportedBackend(backend)||backend===localBackend)return
  localBackend=backend
  try{globalThis.localStorage?.setItem(pref,backend)}catch{}
}

export function garmentKey(key,backend=garmentBackend()){
  if(key&&supportedBackend(backend))return key+'/'+backend
}

export function garmentDevice(){
  const backend=garmentBackend()
  return backend==='metal'?'Apple Metal':backend==='cuda'?'NVIDIA CUDA':backend==='cpu'?'CPU':'Automatic'
}
