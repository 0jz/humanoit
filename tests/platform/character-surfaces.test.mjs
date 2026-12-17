import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtemp,mkdir,readFile,readdir,rm,symlink,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {basename,dirname,join,resolve} from 'node:path'
import {checkSurfaces,convertSurfaces} from '../../services/character-surfaces/index.mjs'
import recipe from '../../services/character-surfaces/recipe.json' with {type:'json'}
import {readMountedFile,availableMountedFiles} from '../../services/package-store.mjs'
import {installCharacter} from '../../services/character-install.mjs'
import {managedFolder,characterPackages} from '../../services/character-catalog.mjs'
import runtime from '../../services/epic-runtime.json' with {type:'json'}
import tables from '../../services/epic-tables.json' with {type:'json'}
import files from '../../services/pack-files.json' with {type:'json'}
import pins from '../../services/character-pins.json' with {type:'json'}
import {makeupTypes} from '../../src/portrait/makeup.js'
import {lashTypes} from '../../src/portrait/head-properties.js'

const names=recipe.inputs.map(path=>basename(path))
const outputPaths=dir=>Object.fromEntries(recipe.outputs.map(key=>[key,join(dir,key)]))
async function sandbox(t){
  const dir=await mkdtemp(join(tmpdir(),'humanoit-test-surfaces-'))
  t.after(()=>rm(dir,{force:true,recursive:true}))
  return dir
}

test('only the iris color palette is installed and exposed by the surface package',()=>{
  const expected=['Runtime/epic/eyes/picker.bin','Runtime/epic/eyes/picker.png']
  assert.deepEqual(names,['T_iris_color_picker.uasset'])
  assert.deepEqual(recipe.inputs,names.map(name=>pins.inputs[name].path))
  assert.deepEqual(recipe.outputs,expected)
  assert.deepEqual(pins.groups.surfaces.inputs,names)
  assert.deepEqual(pins.groups.surfaces.outputs,expected)
  assert.equal(characterPackages.surfaces.bytes,pins.inputs[names[0]].compressed)
  const surface=key=>/^epic\/(eyes|head-material|makeup)\//.test(key)
  assert.deepEqual(runtime.filter(surface).map(key=>'Runtime/'+key),expected)
  assert.ok(!tables.includes('portrait/head-textures.json'))
  assert.deepEqual(Object.keys(files).filter(key=>key.startsWith('Runtime/')&&surface(key.slice(8))),expected)
  assert.ok(!files['Tables/portrait/head-textures.json'])
  assert.ok(!Object.keys(pins.inputs).some(key=>/^T_(?:BlushMakeup_|EyeMakeup_|LipsMakeup_|FoundationConcealer_|Eyelashes_)/.test(key)))
})

test('the editor provides the previews and only the saved color palette remains in the eye package',async()=>{
  const makeup=Object.values(makeupTypes).flat().filter(id=>id!=='None')
  const lashes=lashTypes.filter(id=>id!=='none')
  const previews=[...makeup,...lashes,'teeth'].map(id=>'thumbs/features/'+id+'.webp')
  const assets=(await readFile('services/web-assets.txt','utf8')).trim().split(/\r?\n/)
  for(let i=1;i<=12;i++)previews.push('thumbs/features/eye-'+String(i).padStart(2,'0')+'.webp')
  assert.equal(previews.length,34)
  assert.deepEqual(assets.filter(key=>key.startsWith('thumbs/features/')).sort(),previews.sort())
  for(const path of previews){
    const bytes=await readFile('public/'+path)
    assert.equal(bytes.toString('ascii',8,12),'WEBP',path)
  }
  assert.ok(!recipe.inputs.some(path=>path.includes('/Content/UI/')))
  assert.ok(!names.some(name=>/^T_(EyePreset_|HairColorImage)/.test(name)))
})

test('missing, truncated and linked inputs fail before running native conversion',async t=>{
  const dir=await sandbox(t),outputs=outputPaths(dir)
  const key=names[0],file=join(dir,key),link=join(dir,'linked')
  await writeFile(file,'untouched')
  const run=sources=>convertSurfaces({sources,outputs})
  await assert.rejects(run({}),/Missing surface input/)
  await assert.rejects(run({[key]:'relative'}),/Missing surface input/)
  await assert.rejects(run({[key]:file}),/Invalid surface input/)
  await symlink(file,link,'file')
  await assert.rejects(run({[key]:link}),/Invalid surface input/)
  assert.equal(await readFile(file,'utf8'),'untouched')
  assert.deepEqual((await readdir(dir)).sort(),[key,'linked'].sort())
})

test('surface installation rejects ambiguous destinations and respects cancellation before probing',async t=>{
  const dir=await sandbox(t)
  const outputs=outputPaths(dir),[first,second]=recipe.outputs
  outputs[second]=outputs[first]
  await assert.rejects(convertSurfaces({sources:{},outputs}),/distinct staging path/)
  const signal=AbortSignal.abort()
  await assert.rejects(checkSurfaces({signal}),{name:'AbortError'})
  await assert.rejects(convertSurfaces({signal,sources:{},outputs}),{name:'AbortError'})
  assert.deepEqual(await readdir(dir),[])
})

test('a verified older palette works offline while retired masks remain private and untouched',async t=>{
  const root=await sandbox(t),pack=join(root,'empty'),folder=join(root,managedFolder,'surfaces')
  await mkdir(pack)
  const old=['Runtime/epic/makeup/Cupid.bin','Runtime/epic/head-material/ShortFine.png','Tables/portrait/head-textures.json']
  for(const key of [...recipe.outputs,...old]){
    const path=join(folder,key)
    await mkdir(dirname(path),{recursive:true})
    await writeFile(path,key)
  }
  for(const key of recipe.outputs){
    const pin=files[key]
    t.after(()=>{files[key]=pin})
    files[key]={bytes:Buffer.byteLength(key),sha256:createHash('sha256').update(key).digest('hex')}
  }
  await installCharacter('surfaces',{root,pack,signal:new AbortController().signal,progress:()=>{},
    prepareTools:()=>assert.fail('unexpected conversion'),receivePack:()=>assert.fail('unexpected download')})
  assert.deepEqual((await availableMountedFiles(pack,root)).sort(),recipe.outputs)
  for(const key of old){
    await assert.rejects(readMountedFile(key,pack,root),/Unknown package file/)
    assert.equal(await readFile(join(folder,key),'utf8'),key)
  }
})

// This opt-in test works with the downloaded input directory. It never
// contacts a publisher or loads executable code from the source folder.
const inputs=process.env.HUMANOIT_SURFACES_TEST_INPUTS
test('licensed surface inputs convert to every installed format with the original SHA-256',
  {skip:!inputs},async t=>{
    const status=await checkSurfaces()
    assert.ok(status.available,status.reason)
    const dir=await sandbox(t)
    const outputs=outputPaths(dir)
    const sources=Object.fromEntries(names.map(name=>[name,resolve(inputs,name)]))
    for(const parent of new Set(Object.values(outputs).map(dirname)))await mkdir(parent,{recursive:true})
    const stages=[]
    await convertSurfaces({sources,outputs,progress:stage=>stages.push(stage)})
    assert.ok(stages.length>=2)
    for(const [key,path] of Object.entries(outputs)){
      const bytes=await readFile(path)
      assert.equal(bytes.length,files[key].bytes,key)
      assert.equal(createHash('sha256').update(bytes).digest('hex'),files[key].sha256,key)
    }
  })
