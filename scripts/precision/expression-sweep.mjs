// Compare two editable identities under identical expressions. Only the head
// surface is measured, in its local frame before neck placement or animation.
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {parseArgs} from 'node:util'
import {expressions,faceSettings} from '../../src/head/catalog.js'
import {Vector3} from 'three'
import {stateType} from '../../src/state/binary.js'

// Match the projected area guard in src/precision/solve/step.js. A large
// rotation alone can reduce this ratio, so inspect flags before editing.
const threshold=.07
export function projectedAreas(triangles,control,candidate){
  if(control.length!==candidate.length||control.length%3||triangles.length%3||
    !control.every(Number.isFinite)||!candidate.every(Number.isFinite))throw Error('Invalid head geometry')
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),p=new Vector3(),q=new Vector3()
  function cross(out,v,i,j,k){
    a.fromArray(v,i)
    return out.crossVectors(b.fromArray(v,j).sub(a),c.fromArray(v,k).sub(a))
  }
  let min=Infinity,vertices,measured=0,degenerate=0,low=0,reversed=0
  for(let i=0;i<triangles.length;i+=3){
    const u=triangles[i]*3,v=triangles[i+1]*3,w=triangles[i+2]*3
    // The rig's shared topology also contains neck seams and body triangles.
    if(Math.max(u,v,w)>=control.length)continue
    const area=cross(p,control,u,v,w).lengthSq()
    if(area<=1e-16){degenerate++;continue}
    const ratio=p.dot(cross(q,candidate,u,v,w))/area
    if(!Number.isFinite(ratio))throw Error('Invalid triangle')
    measured++
    if(ratio<min){min=ratio;vertices=[u/3,v/3,w/3]}
    if(ratio<threshold)low++
    if(ratio<0)reversed++
  }
  if(!measured)throw Error('No usable head triangles')
  return {measured,degenerate,low,reversed,min,vertices}
}

export function sweep(triangles,evaluate,baseline,candidate,channel='blink'){
  const control=expressions.find(c=>c.id===channel)
  if(!control)throw Error('Unknown expression channel '+channel)
  const poses=[]
  for(let i=control.min*100;i<=control.max*100;i++)poses.push({[channel]:i/100})
  const steps=poses.length
  poses.push('smile','laugh','teeth','surprise','concern','browQuery','browFurrow',
    {blinkL:1},{blinkR:1},{squint:.7,smile:.5},{smile:.8,blink:1,jawOpen:.4},
    {lookX:-.75},{lookX:.75},{lookY:-.75},{lookY:.75},{jawOpen:.65})
  const run=(head,expression)=>evaluate({...head,expression,rawExpression:{}})
  const references=poses.map(expr=>run(baseline,expr).slice())
  const flags=[]
  let worst,flaggedSteps=0
  for(const [i,expression] of poses.entries()){
    const row={expression,...projectedAreas(triangles,references[i],run(candidate,expression))}
    if(!worst||row.min<worst.min)worst=row
    if(row.low){
      if(i<steps)flaggedSteps++
      flags.push(row)
    }
  }
  return {channel,threshold,steps,flaggedSteps,extraPoses:poses.slice(steps),worst,flags}
}

export async function readIdentity(rig,bytes){
  if(stateType(bytes)==='face'){
    const {importCreatorFace}=await import('../../src/state/face.js')
    return (await importCreatorFace({head:rig},bytes)).head
  }
  const {parseFace}=await import('../../src/precision/document.js')
  const value=JSON.parse(new TextDecoder().decode(bytes))
  const version=value?.head?value.version??1:1
  return parseFace({version,name:'Sweep',head:value?.head??value},rig).head
}

async function main(){
  const {values,positionals}=parseArgs({allowPositionals:true,options:{baseline:{type:'string'},channel:{type:'string'}}})
  if(positionals.length!==1)throw Error('Usage: node scripts/precision/expression-sweep.mjs candidate.face.json [--baseline prior.face] [--channel blink] (JSON or binary Creator face)')
  const {readEpic}=await import('../../src/epic/archive.js')
  let data,rig
  try{
    const {loadHead}=await import('../../src/head/index.js')
    data=await readEpic()
    rig=await loadHead(data)
    await rig.enableCreator()
  }catch(error){
    throw Error('Check character packages in Settings → Integrations → Packages. '+error.message)
  }
  const read=file=>readIdentity(rig,readFileSync(file))
  const baseline=values.baseline?await read(values.baseline):faceSettings()
  const evaluate=head=>rig.apply({positions:data.anchor},head).head.anchor
  const report=sweep(data.triangles,evaluate,baseline,await read(positionals[0]),values.channel)
  console.log(JSON.stringify({baseline:values.baseline?'provided':'neutral',...report}))
  if(report.flags.length)process.exitCode=1
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  main().catch(error=>{console.error(error.message);process.exitCode=2})
}
