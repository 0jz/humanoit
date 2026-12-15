import {test} from 'node:test'
import assert from 'node:assert/strict'
import {captureFeet} from '../../src/extremities/foot-presets.js'
import {saveFeet,listFeet,renameFeet,deleteFeet} from '../../src/platform/foot-library.js'

const sample=()=>captureFeet({engine:'epic',digits:{left:{bigtoeLength:5},right:{bigtoeLength:-5}},look:{}})

// Exercise the editor's shared IndexedDB transaction adapter with synthetic
// data. Reads and writes clone rows, and read callbacks can enqueue a write.
function library(t){
  const data=new Map()
  function transaction(tables,mode){
    assert.deepEqual(tables,['assets'])
    const store={
      add(value,key){assert.ok(!data.has(key));return this.put(value,key)},
      put(value,key){assert.equal(mode,'readwrite');data.set(key,structuredClone(value));return {}},
      delete(key){assert.equal(mode,'readwrite');data.delete(key)},
      get(key){
        const req={result:structuredClone(data.get(key))}
        fire=()=>req.onsuccess()
        return req
      },
      openCursor({lower,upper}){
        const req={}
        const entries=[...data].filter(([key])=>lower<=key&&key<=upper)
        fire=()=>{
          const entry=entries.shift()
          req.result=entry&&{key:entry[0],value:structuredClone(entry[1]),continue:fire}
          req.onsuccess()
        }
        return req
      }
    }
    let fire
    const tx={objectStore:()=>store}
    queueMicrotask(()=>{fire?.();tx.oncomplete()})
    return tx
  }
  globalThis.IDBKeyRange={bound:(lower,upper)=>({lower,upper})}
  globalThis.indexedDB={open(){
    const req={result:{transaction}}
    queueMicrotask(()=>req.onsuccess())
    return req
  }}
  t.after(()=>{delete globalThis.indexedDB;delete globalThis.IDBKeyRange})
  return data
}

test('custom foot identities share the browser library and isolate other recipes',async t=>{
  const data=library(t)
  const before={name:'Unrelated',updated:1}
  data.set('face:kept',before)
  const feet=sample(),pending=saveFeet('  Asymmetric  ',feet)
  feet.left.digits.bigtoeLength=9
  const saved=await pending
  assert.equal(saved.name,'Asymmetric')
  assert.deepEqual(saved.identity,sample())
  saved.identity.left.digits.bigtoeLength=8
  const [loaded]=await listFeet()
  assert.deepEqual(loaded.identity,sample())
  const other=await saveFeet(loaded.name,loaded.identity)
  assert.notEqual(other.id,saved.id)
  const renamed=await renameFeet(saved.id,'  New name  ')
  assert.equal(renamed.name,'New name')
  assert.deepEqual(renamed.identity,sample())
  assert.deepEqual((await listFeet()).find(row=>row.id===saved.id),renamed)
  await deleteFeet(saved.id)
  await assert.rejects(renameFeet(saved.id,'Resurrect'),/no longer/)
  assert.deepEqual(await listFeet(),[other])
  await assert.rejects(saveFeet(' ',sample()),/name/)
  await assert.rejects(renameFeet(other.id,'X'.repeat(65)),/name/)
  await assert.rejects(deleteFeet('face:kept'),/ID/)
  await assert.rejects(deleteFeet('defined-instep'),/ID/)
  await assert.rejects(saveFeet('Future',{...sample(),version:99}))
  const future=crypto.randomUUID()
  data.set('foot:'+future,{...other,id:future,identity:{...sample(),version:99}})
  data.set('foot:'+crypto.randomUUID(),{...other,name:'Mismatched key'})
  const snapshot=structuredClone(data)
  assert.deepEqual(await listFeet(),[other])
  await assert.rejects(renameFeet(future,'Rewrite'))
  await assert.rejects(deleteFeet(future))
  assert.deepEqual(data,snapshot)
  assert.equal(data.size,4)
  assert.equal(data.get('face:kept'),before)
})
