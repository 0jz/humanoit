// Inputs, outputs and conversion programs are fixed by the release. The
// caller owns the staging directory. No character data is served from here.
import {lstat,mkdtemp,open,readFile,rm,unlink} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {basename,isAbsolute,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {runCharacterPython} from '../character-grooms/decoder.mjs'
import {verifiedOutput} from '../character-tools/results.mjs'
import pins from '../character-pins.json' with {type:'json'}
import recipe from './recipe.json' with {type:'json'}

const script=fileURLToPath(new URL('./convert.py',import.meta.url))

async function sandbox(signal,run){
  signal?.throwIfAborted()
  const cwd=await mkdtemp(join(tmpdir(),'humanoit-dna-'))
  try{
    return await run(cwd)
  }finally{
    await rm(cwd,{force:true,recursive:true,maxRetries:3})
  }
}

export async function checkDna({signal}={}){
  try{
    await sandbox(signal,cwd=>runCharacterPython(script,['--check'],{cwd,signal}))
    return {available:true}
  }catch{
    signal?.throwIfAborted()
    const reason='Set HUMANOIT_CHARACTER_PYTHON to an absolute Python 3.10+ path with NumPy and restart the local service.'
    return {available:false,reason}
  }
}

export async function convertDna({sources,outputs,progress=()=>{},signal}){
  signal?.throwIfAborted()
  const paths=recipe.outputs.map(key=>outputs[key])
  if(paths.some(path=>!path||!isAbsolute(path))||new Set(paths).size!==paths.length)
    throw Error('Expected distinct staging paths for all dna outputs.')
  const records={}
  for(const expected of recipe.inputs){
    signal?.throwIfAborted()
    const name=basename(expected),pin=pins.inputs[name],path=sources[name]
    if(!path||!isAbsolute(path)||pin?.path!==expected||!pin.sha256)
      throw Error('Missing dna input · '+name)
    const info=await lstat(path).catch(()=>null)
    if(!info?.isFile()||info.size!==pin.bytes)throw Error('Invalid dna input · '+name)
    records[name]={path,bytes:pin.bytes,sha256:pin.sha256}
  }
  await sandbox(signal,async cwd=>{
    progress('Building DNA templates, posing controls and topology')
    await runCharacterPython(script,[],{cwd,signal,input:JSON.stringify(records)})
    signal?.throwIfAborted()
    progress('Checking the DNA and posing files')
    // Verify all outputs before the first write. Only clean up files that
    // this invocation opened exclusively, never a caller's original files.
    const buffers=[]
    for(const [i,key] of recipe.outputs.entries()){
      signal?.throwIfAborted()
      buffers.push(verifiedOutput(key,await readFile(join(cwd,String(i)),{signal})))
    }
    const created=[]
    try{
      for(const [i,path] of paths.entries()){
        signal?.throwIfAborted()
        const file=await open(path,'wx',0o600)
        created.push(path)
        try{await file.writeFile(buffers[i],{signal})}finally{await file.close()}
      }
      signal?.throwIfAborted()
    }catch(error){
      await Promise.allSettled(created.map(path=>unlink(path)))
      throw error
    }
  })
}
