import test from 'node:test'
import assert from 'node:assert/strict'
import {unzipSync,zipSync} from 'fflate'
import {project} from '../../src/app/models.js'
import {captureFace,useFace,sameFace} from '../../src/app/face-recipe.js'
import {bundle,readProject,normalizeProject,checkedFace} from '../../src/app/storage.js'
import {packFaceMap,mapSize} from '../../src/skin/face-map.js'

const card=(s,name)=>checkedFace({...captureFace(s),name,id:crypto.randomUUID(),thumb:'data:image/jpeg;base64,QQ=='})
test('swapping identities preserves the expression, body, hair, wardrobe, camera and references',()=>{
  const s=project('asian'),other=project('neutral')
  s.head.expression={smile:.5}
  s.head.rawExpression={jaw:.4}
  s.head.teeth={jawOpen:.7}
  s.look.hairColor='#aaaaaa'
  s.look.groom={cut:'test'}
  s.look.keyPower=46
  s.look.skinBodySpots=31
  s.attachments.faceReferenceFront={id:'test'}
  s.wardrobe={items:[{id:1}]}
  s.camera={focal:82}
  other.head.anatomy={left:{hairTuft:75}}
  other.head.tissue=true
  other.head.expression={blink:1}
  other.look.keyPower=160
  other.look.eyeInnerMix=23
  other.look.browLength=78
  const before=structuredClone(s),a=card(s,'First'),b=card(other,'Second')
  useFace(s,b)
  assert.ok(sameFace(s,b))
  assert.deepEqual(s.head.expression,before.head.expression)
  assert.deepEqual(s.head.rawExpression,before.head.rawExpression)
  assert.equal(s.head.teeth.jawOpen,.7)
  assert.equal(s.look.keyPower,46)
  assert.equal(s.look.skinBodySpots,31)
  assert.equal(s.look.browLength,78)
  s.head.anatomy.left.hairTuft=4
  assert.equal(b.head.anatomy.left.hairTuft,75)
  assert.ok(!sameFace(s,b))
  useFace(s,a)
  assert.deepEqual(s,before)
  useFace(s,b,true)
  assert.equal(s.look.keyPower,160)
  useFace(s,a,true)
  assert.deepEqual(s,before)
})
test('several face maps survive a portable archive, and missing or corrupt faces fail closed',async()=>{
  const s=project('asian')
  const pixels=new Uint8Array(mapSize*mapSize*3)
  s.faceLibrary=Array.from({length:4},(_,i)=>{
    const q=project('asian')
    q.look.faceMap=packFaceMap(pixels.fill(i))
    return card(q,'Face '+i)
  })
  const bytes=await bundle(s)
  const copy=await readProject(bytes)
  assert.deepEqual(copy.faceLibrary,s.faceLibrary)
  copy.faceLibrary[0].head.values.noseWidth=13
  assert.equal(s.faceLibrary[0].head.values.noseWidth,undefined)
  const files=unzipSync(bytes)
  assert.ok(files['project.json'].length<2e6)
  files['faces.json'][1]^=1
  await assert.rejects(readProject(zipSync(files)),/face library/)
  delete files['faces.json']
  await assert.rejects(readProject(zipSync(files)),/face library/)
  assert.equal((await readProject(bytes,undefined,{faceOnly:true})).faceLibrary,undefined)
})
test('legacy projects have no inherited collection and imported library data is validated',async()=>{
  const s=project('asian'),a=card(s,'A')
  assert.equal((await readProject(await bundle(s))).faceLibrary,undefined)
  for(const faceLibrary of [[a,a],[{...a,thumb:'https://invalid.example/'}],[{...a,look:{faceMap:'bad'}}],[{...a,head:{preset:'neutral',test:'a'.repeat(3000)}}]]){
    assert.throws(()=>normalizeProject({...s,faceLibrary}))
  }
  assert.throws(()=>captureFace({...s,attachments:{face:{id:'dna'}}}),/imported/)
})
