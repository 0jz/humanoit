// Every file Humanoit keeps on this computer lives under one data root:
// HUMANOIT_HOME when set, otherwise ~/Humanoit. Deleting that folder removes
// Humanoit's local state. Resolve every location here, never with homedir().
// scripts/cloth-bake/setup.sh, companion/install.mjs and the macOS launcher
// repeat the few rules they need because they run before this module is trusted.
import {existsSync} from 'node:fs'
import {homedir} from 'node:os'
import {join,posix,win32} from 'node:path'

export function humanoitPaths({env=process.env,home=homedir(),platform=process.platform,arch=process.arch,exists=existsSync}={}){
  const path=platform==='win32'?win32:posix
  const root=path.resolve(env.HUMANOIT_HOME||path.join(home,'Humanoit'))
  const at=(...parts)=>path.join(root,...parts)
  // Earlier versions kept some state in per-platform folders. Keep using an
  // existing one until the new location exists, so no files have to move.
  // An explicit HUMANOIT_HOME is a self-contained root and never falls back.
  const appData=platform==='darwin'?path.join(home,'Library','Application Support','Humanoit'):
    platform==='win32'?path.join(env.LOCALAPPDATA||path.join(home,'AppData','Local'),'Humanoit'):null
  function prefer(current,old,file=''){
    if(env.HUMANOIT_HOME||!old)return current
    return !exists(path.join(current,file))&&exists(path.join(old,file))?old:current
  }
  const privateAssets=at('PrivateAssets')
  const state=path.join(privateAssets,'Companion')
  return {
    root,
    releases:at('Companion'),
    tools:at('Tools'),
    projects:at('Projects'),
    privateAssets,
    epic:env.HUMANOIT_EPIC_ROOT||path.join(privateAssets,'Epic'),
    // Developer pack used by the editor's dev server and package scripts.
    models:env.HUMANOIT_PACKAGES_ROOT||path.join(privateAssets,'Packages'),
    speech:path.join(privateAssets,'Speech'),
    motion:path.join(privateAssets,'Motion'),
    sourceModels:path.join(privateAssets,'Models'),
    connections:path.join(state,'connections.json'),
    hairJobs:prefer(path.join(state,'hair-jobs'),path.join(home,'.forma','hair-jobs')),
    settings:prefer(at('Settings'),appData||path.join(env.XDG_CONFIG_HOME||path.join(home,'.config'),'humanoit'),'api-keys.json'),
    safeHair:path.join(prefer(at('Runtimes','safe-hair'),appData&&path.join(appData,'safe-hair')),'v1-'+arch),
    cloth:path.resolve(env.FORMA_NEDO_HOME||prefer(at('Runtimes','cloth-bake'),
      platform==='win32'&&env.LOCALAPPDATA?path.join(env.LOCALAPPDATA,'Humanoit','cloth-bake'):
        path.join(home,'.local','share','ultrahuman','cloth-bake'))),
    python:at('Runtimes','python'),
    uvCache:at('Caches','uv'),
    warpCache:at('Caches','warp'),
    clothNative:prefer(at('Caches','cloth-native'),path.join(home,'.cache','forma','cloth')),
    logs:prefer(at('Logs'),platform==='darwin'?path.join(home,'Library','Logs','Humanoit'):null)
  }
}

// Companion's package store. Older installations and local extras are read-only
// mounts. Neither is needed to download character data.
export function companionPaths(home=homedir(),env=process.env){
  const {privateAssets}=humanoitPaths({home,env})
  const base=join(privateAssets,'Companion')
  const root=env.HUMANOIT_PACKAGES_ROOT||join(base,'Packages')
  // Explicit developer mounts are read only. Never replace a supplied pack.
  if(env.HUMANOIT_EPIC_ROOT)return {pack:env.HUMANOIT_EPIC_ROOT,root}
  return {pack:join(base,'Imported'),root,source:env.HUMANOIT_IMPORT_ROOT||join(privateAssets,'Epic')}
}

// The environment tools write their caches to, for processes Companion and
// its setup scripts start.
export function cacheEnv(paths=humanoitPaths()){
  return {HUMANOIT_HOME:paths.root,WARP_CACHE_PATH:paths.warpCache,HUMANOIT_CLOTH_CACHE:paths.clothNative}
}
