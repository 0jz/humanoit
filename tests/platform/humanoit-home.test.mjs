import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdirSync,writeFileSync} from 'node:fs'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve,win32} from 'node:path'
import {companionPaths,humanoitPaths} from '../../services/humanoit-home.mjs'
import {nativeRuntime} from '../../companion/native.mjs'

async function home(t){
  const dir=await mkdtemp(join(tmpdir(),'Humanoit home '))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  return dir
}
const mac=(dir,env={})=>humanoitPaths({home:dir,env,platform:'darwin',arch:'arm64'})

test('every location defaults to ~/Humanoit',async t=>{
  const dir=await home(t),root=join(dir,'Humanoit'),p=mac(dir)
  assert.equal(p.root,root)
  for(const [key,value] of Object.entries(p))assert(value.startsWith(root),key+' is outside the root: '+value)
  assert.equal(p.releases,join(root,'Companion'))
  assert.equal(p.connections,join(root,'PrivateAssets/Companion/connections.json'))
  assert.equal(p.settings,join(root,'Settings'))
  assert.equal(p.safeHair,join(root,'Runtimes/safe-hair/v1-arm64'))
  assert.equal(p.cloth,join(root,'Runtimes/cloth-bake'))
  assert.deepEqual(companionPaths(dir,{}),{pack:join(root,'PrivateAssets/Companion/Imported'),
    root:join(root,'PrivateAssets/Companion/Packages'),source:join(root,'PrivateAssets/Epic')})
})

test('HUMANOIT_HOME moves every location and never falls back to older folders',async t=>{
  const dir=await home(t),custom=join(dir,'Elsewhere')
  mkdirSync(join(dir,'Library/Application Support/Humanoit/safe-hair'),{recursive:true})
  mkdirSync(join(dir,'.local/share/ultrahuman/cloth-bake'),{recursive:true})
  const p=mac(dir,{HUMANOIT_HOME:custom})
  for(const [key,value] of Object.entries(p))assert(value.startsWith(custom),key+' is outside the root: '+value)
  assert.equal(humanoitPaths({home:dir,env:{HUMANOIT_HOME:'relative'}}).root,resolve('relative'))
  assert.equal(companionPaths(dir,{HUMANOIT_HOME:custom}).root,join(custom,'PrivateAssets/Companion/Packages'))
})

test('explicit overrides keep their meaning',async t=>{
  const dir=await home(t),env={HUMANOIT_PACKAGES_ROOT:'/packs',HUMANOIT_EPIC_ROOT:'/epic',FORMA_NEDO_HOME:'/nedo'}
  const p=mac(dir,env)
  assert.equal(p.models,'/packs')
  assert.equal(p.epic,'/epic')
  assert.equal(p.cloth,'/nedo')
  assert.deepEqual(companionPaths(dir,env),{pack:'/epic',root:'/packs'})
  assert.equal(companionPaths(dir,{HUMANOIT_IMPORT_ROOT:'/import'}).source,'/import')
  assert.equal(nativeRuntime({home:dir,env:{FORMA_NEDO_HOME:'/nedo'}}).root,'/nedo')
})

test('existing installations keep using older folders until the new one exists',async t=>{
  const dir=await home(t),root=join(dir,'Humanoit')
  const legacy={
    settings:join(dir,'Library/Application Support/Humanoit'),
    cloth:join(dir,'.local/share/ultrahuman/cloth-bake'),
    clothNative:join(dir,'.cache/forma/cloth'),
    hairJobs:join(dir,'.forma/hair-jobs'),
    logs:join(dir,'Library/Logs/Humanoit')
  }
  for(const path of Object.values(legacy))mkdirSync(path,{recursive:true})
  // An empty settings folder is not enough. The keys file decides.
  assert.equal(mac(dir).settings,join(root,'Settings'))
  writeFileSync(join(legacy.settings,'api-keys.json'),'{}')
  mkdirSync(join(legacy.settings,'safe-hair'))
  const old=mac(dir)
  for(const [key,path] of Object.entries(legacy))assert.equal(old[key],path,key)
  assert.equal(old.safeHair,join(legacy.settings,'safe-hair/v1-arm64'))
  for(const path of ['Settings/api-keys.json','Runtimes/cloth-bake','Runtimes/safe-hair','Caches/cloth-native',
    'PrivateAssets/Companion/hair-jobs','Logs']){
    mkdirSync(join(root,path),{recursive:true})
  }
  const current=mac(dir)
  for(const key of Object.keys(legacy))assert(current[key].startsWith(root),key)
  assert.equal(current.safeHair,join(root,'Runtimes/safe-hair/v1-arm64'))
})

test('Windows keeps its LOCALAPPDATA folders and uses the profile folder for new installs',()=>{
  const home='C:\\Users\\Test',local='C:\\Users\\Test\\AppData\\Local'
  const present=new Set([win32.join(local,'Humanoit','cloth-bake'),win32.join(local,'Humanoit','api-keys.json')])
  const p=humanoitPaths({home,env:{LOCALAPPDATA:local},platform:'win32',arch:'x64',exists:path=>present.has(path)})
  assert.equal(p.root,'C:\\Users\\Test\\Humanoit')
  assert.equal(p.cloth,win32.join(local,'Humanoit','cloth-bake'))
  assert.equal(p.settings,win32.join(local,'Humanoit'))
  assert.equal(p.safeHair,'C:\\Users\\Test\\Humanoit\\Runtimes\\safe-hair\\v1-x64')
  const fresh=humanoitPaths({home,env:{LOCALAPPDATA:local},platform:'win32',arch:'x64',exists:()=>false})
  assert.equal(fresh.cloth,'C:\\Users\\Test\\Humanoit\\Runtimes\\cloth-bake')
})

test('cloth processes write their caches under the data root',async t=>{
  const dir=await home(t),root=join(dir,'Humanoit')
  const {env}=nativeRuntime({home:dir,env:{},platform:'darwin',arch:'arm64'}).bakeCommand('metal').options
  assert.equal(env.HUMANOIT_HOME,root)
  assert.equal(env.WARP_CACHE_PATH,join(root,'Caches/warp'))
  assert.equal(env.HUMANOIT_CLOTH_CACHE,join(root,'Caches/cloth-native'))
})

// setup.sh sources paths.sh. It must agree with the JS in every case.
test('the cloth setup script resolves the same locations as Companion',{skip:process.platform==='win32'},async t=>{
  const dir=await home(t)
  const script=new URL('../../scripts/cloth-bake/paths.sh',import.meta.url).pathname
  const shell=env=>Object.fromEntries(execFileSync('/bin/sh',['-c','. "$0"; printf "%s\\n" "$root" "$UV_CACHE_DIR" "$UV_PYTHON_INSTALL_DIR" "$WARP_CACHE_PATH" "$HUMANOIT_CLOTH_CACHE"',script],
    {env:{PATH:process.env.PATH,HOME:dir,...env},encoding:'utf8'}).trim().split('\n').map((value,i)=>[i,value]))
  const check=env=>{
    const p=humanoitPaths({home:dir,env})
    assert.deepEqual(shell(env),{0:p.cloth,1:p.uvCache,2:p.python,3:p.warpCache,4:p.clothNative},JSON.stringify(env))
  }
  check({})
  check({HUMANOIT_HOME:join(dir,'custom')})
  check({FORMA_NEDO_HOME:join(dir,'nedo')})
  mkdirSync(join(dir,'.local/share/ultrahuman/cloth-bake'),{recursive:true})
  mkdirSync(join(dir,'.cache/forma/cloth'),{recursive:true})
  check({})
  check({HUMANOIT_HOME:join(dir,'custom')})
  mkdirSync(join(dir,'Humanoit/Runtimes/cloth-bake'),{recursive:true})
  check({})
})
