// Read generated data without executing code from the local workspace.
import {readFileSync,realpathSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {parseTable} from '../src/platform/table.js'
import {generatedKeys,managedFolder} from './character-catalog.mjs'
import {epicRoot} from './epic-paths.mjs'
import tables from './epic-tables.json' with {type:'json'}
import files from './pack-files.json' with {type:'json'}
import {expectedHash,atlasKey,contactKey,conversions} from './package-catalog.mjs'
import {validate,modelRoot} from './package-store.mjs'

function table(root,key,name=key){
  const file=join(realpathSync(root),name)
  if(realpathSync(file)!==file||!expectedHash(files[key],statSync(file).size))throw Error('Unexpected table file.')
  return validate(readFileSync(file),files[key]).toString('utf8')
}
export function loadTables(root=epicRoot,models=modelRoot){
  function readTable(key){
    const name='Tables/'+key
    try{return table(root,name)}
    catch(error){
      const group=generatedKeys.get(name)
      if(!group)throw error
      return table(models,name,join(managedFolder,group,name))
    }
  }
  const data=Object.fromEntries(tables.map(key=>[key,parseTable(key,readTable(key))]))
  // Worker contacts and geometry need synchronous access. Only literal
  // verified data crosses this boundary, never a generated JS module.
  for(const key of [atlasKey,contactKey]){
    try{data[key]=table(root,key)}catch{/* An unavailable add-on must not block standard editing. */}
  }
  if(!data[atlasKey]){
    try{data[atlasKey]=table(models,atlasKey,conversions.anatomy.path)}catch{}
  }
  return data
}
