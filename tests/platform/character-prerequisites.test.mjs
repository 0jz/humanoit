import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import test from 'node:test'
import {characterInstallSize,characterPackages} from '../../services/character-catalog.mjs'
import {installCharacter} from '../../services/character-install.mjs'
import decoder from '../../services/character-grooms/decoder-pins.json' with {type:'json'}
import files from '../../services/pack-files.json' with {type:'json'}
import {editorFileSize} from '../../src/app/editor-file-size.js'

const decoderBytes=Math.max(...Object.values(decoder.inputs).map(item=>item.compressed))
const decoderGroups=['surfaces','grooms']
const groups=Object.values(characterPackages)

test('review counts one decoder only when a missing group needs it, including older Companion behavior',()=>{
  const remaining=groups.filter(group=>!decoderGroups.includes(group.id))
  const bytes=characterInstallSize(remaining)
  assert.deepEqual(editorFileSize(remaining,[]),{total:bytes,needsPython:true,needsDecoder:false})
  assert.equal(editorFileSize(remaining,[],true,false).total,bytes+decoderBytes)
  assert.equal(editorFileSize(remaining,[],false,false).total,bytes)
  assert.equal(editorFileSize([characterPackages.maps],[]).needsPython,false)
  assert.equal(editorFileSize([],[{bytes:37}]).total,37)
  assert.equal(editorFileSize(groups,[]).total,characterInstallSize(groups)+decoderBytes)
})

test('review and installation agree on decoder requirements before fetching any sources',async t=>{
  const root=await mkdtemp(join(tmpdir(),'humanoit-prerequisites-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  const stop=Error('stop before setup')
  const options={root,pack:root,signal:new AbortController().signal,progress:()=>{},
    receivePack:()=>assert.fail('unexpected network request')}
  for(const group of groups){
    const {id}=group
    const decoder=decoderGroups.includes(id)
    assert.equal(editorFileSize([group],[]).needsDecoder,decoder,id)
    const calls=[]
    const run=()=>installCharacter(id,{...options,prepareTools({withDecoder}){
      calls.push(withDecoder)
      throw stop
    }})
    if(id==='maps'){
      await assert.rejects(run(),/body model/)
      assert.deepEqual(calls,[])
      continue
    }
    await assert.rejects(run(),stop)
    assert.deepEqual(calls,[decoder],id)
    if(!decoder)continue

    // A preinstalled group skips setup only if every file passes its digest.
    for(const key of group.outputs){
      const path=join(root,key),data=Buffer.from(key)
      const original=files[key]
      t.after(()=>{files[key]=original})
      files[key]={bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')}
      await mkdir(dirname(path),{recursive:true})
      await writeFile(path,data)
    }
    await run()
    assert.deepEqual(calls,[true])
    const last=group.outputs.at(-1)
    await writeFile(join(root,last),Buffer.alloc(files[last].bytes))
    await assert.rejects(run(),stop)
    assert.deepEqual(calls,[true,true])
  }
})
