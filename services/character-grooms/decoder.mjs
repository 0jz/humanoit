// Only a release-pinned decoder can run. Neither a project nor the browser
// supplies the executable path, source URL or digest.
import {execFile} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync} from 'node:fs'
import {lstat,mkdir,readFile,writeFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {isAbsolute,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {promisify} from 'node:util'
import {fetchSources,privateDirectory,SetupError} from '../character-download.mjs'
import {companionPaths} from '../companion-install.mjs'
import {conversionEnv,verifiedPython} from '../character-tools/python.mjs'
import {pythonFailure} from '../character-tools/results.mjs'
import pins from './decoder-pins.json' with {type:'json'}

const execute=promisify(execFile)
const win=process.platform==='win32'
const home=homedir()
const folder='decoder-'+pins.version
const name='Oodle '+pins.version
const mac=process.platform==='darwin'
const linuxArm64=process.platform==='linux'&&process.arch==='arm64'
const arm64CrateDir=fileURLToPath(new URL('../../native/oodle-arm64',import.meta.url))
const arm64BuiltLib=join(arm64CrateDir,'target','release','liboodle_arm64.so')
const record=process.arch==='x64'||(mac&&process.arch==='arm64')?pins.inputs[process.platform]:null
const missing='Set HUMANOIT_GROOM_OODLE to the licensed '+name+' library or clear the override and retry Download.'
const pending=linuxArm64
  ?'Choose Download in the editor to build the native Linux ARM64 OodleLZ decoder (requires cargo) or set HUMANOIT_GROOM_OODLE.'
  :'Choose Download in the editor to install and verify '+name+' after reviewing the publisher terms.'
const unsupported='The local texture and hairstyle decoder is unavailable for this platform.'

async function readElfBytes(file,signal){
  if(!file||!isAbsolute(file))return
  const info=await lstat(file).catch(()=>null)
  if(!info?.isFile()||info.size<1024)return
  const bytes=await readFile(file,{signal})
  // Verify ELF magic (\x7fELF) on Linux ARM64 native shared library.
  if(bytes.length>=4&&bytes[0]===0x7f&&bytes[1]===0x45&&bytes[2]===0x4c&&bytes[3]===0x46)return bytes
}

async function verifiedBytes(file,signal){
  if(!file||!isAbsolute(file))return
  const info=await lstat(file).catch(()=>null)
  if(!info?.isFile()||info.size!==record.bytes)return
  const bytes=await readFile(file,{signal})
  if(createHash('sha256').update(bytes).digest('hex')===record.sha256)return bytes
}

async function localDecoder(signal){
  signal?.throwIfAborted()
  const override=process.env.HUMANOIT_GROOM_OODLE
  if(linuxArm64){
    if(override)return readElfBytes(override,signal)
    return readElfBytes(arm64BuiltLib,signal)
  }
  if(!record)throw new SetupError(unsupported)
  if(override)return verifiedBytes(override,signal)
  const dir=join(companionPaths().root,folder)
  const current=await lstat(dir).catch(()=>null)
  const installed=current?.isDirectory()&&await verifiedBytes(join(dir,record.sha256),signal)
  if(installed||!mac)return installed
  // Keep previously configured machines working offline.
  return verifiedBytes(join(homedir(),'Library','Caches','Forma','UE5.9','data','liboo2core.dylib'),signal)
}

export async function checkDecoder({signal}={}){
  try{
    if(await localDecoder(signal))return {available:true}
  }catch{
    signal?.throwIfAborted()
  }
  if(!record&&!linuxArm64)return {available:false,reason:unsupported}
  return {available:false,reason:process.env.HUMANOIT_GROOM_OODLE?missing:pending}
}

// Only run from approved setup. Reuse the character downloader's bounded
// transfer, archive checks, per-file digest and atomic private cache.
export async function installDecoder({signal=new AbortController().signal,progress=()=>{}}={}){
  const status=await checkDecoder({signal})
  if(status.available)return status
  if(linuxArm64&&!process.env.HUMANOIT_GROOM_OODLE){
    progress({message:'Building native Linux ARM64 OodleLZ decoder (oozextract)'})
    try{
      await execute('cargo',['build','--release','--locked'],{cwd:arm64CrateDir,signal,timeout:240000})
      if(await readElfBytes(arm64BuiltLib,signal))return {available:true}
    }catch(error){
      signal?.throwIfAborted()
      throw new SetupError('Failed to build native Linux ARM64 OodleLZ decoder with cargo: '+(error?.message||error))
    }
  }
  if(!record||process.env.HUMANOIT_GROOM_OODLE)throw new SetupError(status.reason)
  const {root}=companionPaths()
  try{
    signal.throwIfAborted()
    await mkdir(root,{recursive:true,mode:0o700})
    const dir=await privateDirectory(root,folder)
    await fetchSources(dir,[{...record,name}],{signal,progress:({message})=>{
      if(message)progress({message})
    }})
    if(!await verifiedBytes(join(dir,record.sha256),signal))throw new SetupError(missing)
    return {available:true}
  }catch(error){
    signal.throwIfAborted()
    if(error instanceof SetupError)throw error
    throw new SetupError('Could not download or verify '+name+'. Retry Download or set HUMANOIT_GROOM_OODLE to the licensed library.')
  }
}

export async function stageDecoder(dir){
  const bytes=await localDecoder()
  if(!bytes)throw new SetupError(missing)
  // Load only a private copy of the bytes just checked, even if the
  // original installation is replaced while conversion is in progress.
  await writeFile(join(dir,win?'decoder.dll':'decoder'),bytes,{mode:0o600,flag:'wx'})
}

export function runCharacterPython(script,args,{cwd,signal,input}){
  signal?.throwIfAborted()
  const configured=verifiedPython()||process.env.HUMANOIT_CHARACTER_PYTHON
  if(configured&&!isAbsolute(configured))throw Error('HUMANOIT_CHARACTER_PYTHON requires an absolute path.')
  const venv=join(home,'Humanoit','PrivateAssets','Models','Momentum','venv',win?'Scripts/python.exe':'bin/python')
  const python=configured||(existsSync(venv)?venv:win?'python.exe':'python3')
  const env={PATH:process.env.PATH,HOME:cwd,TMPDIR:cwd,LANG:'en_US.UTF-8'}
  if(win)Object.assign(env,{SystemRoot:process.env.SystemRoot,USERPROFILE:cwd,TEMP:cwd,TMP:cwd})
  return new Promise((resolve,reject)=>{
    const job=execFile(python,['-IB',script,...args],{
      cwd,env:conversionEnv(env),windowsHide:true,maxBuffer:96*1024*1024,encoding:'buffer',timeout:300000
    },(err,stdout,stderr)=>{
      if(signal?.aborted)return reject(signal.reason)
      if(!err)return resolve(stdout)
      if(err.code==='ENOENT'||stderr?.includes('ModuleNotFoundError'))
        return reject(Error('Set HUMANOIT_CHARACTER_PYTHON to Python 3.12 or 3.13 with NumPy 2.5.5 and SciPy 1.18.1. Textures also require Pillow 13.0.0 with WebP.'))
      const group=script.includes('character-surfaces')?'Materials and makeup':
        script.includes('character-dna')?(args[0]==='handles'?'Sculpt handles':'DNA and posing'):'Studio hairstyles'
      reject(pythonFailure(group,{...err,stderr}))
    })
    // Wait for the child to exit before the caller removes its staging files.
    const abort=()=>job.kill()
    signal?.addEventListener('abort',abort,{once:true})
    job.on('close',()=>signal?.removeEventListener('abort',abort))
    job.stdin?.on('error',()=>{}) // Child may exit before reading input.
    job.stdin?.end(input)
  })
}
