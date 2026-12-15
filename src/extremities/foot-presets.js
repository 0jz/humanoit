import {digitControls} from './controls.js'
import {checkedFootDetail,footFields,sourceFootDetail} from './foot-detail.js'
import {restProfile} from './rest-profile.js'

// A foot identity is local to a side. Never copy the project's measurements,
// global skin or polish, joint tracks, accessories, or the rotation of the
// supporting ankle/ball. Even when keeping the current toe gesture we can
// transfer pad, fold and contact responses.
const support=new Set(['ankleFlex','ankleRoll','ankleTurn','ballFlex','ballRoll','ballTurn','archFlex'])
const controls=digitControls.filter(c=>c.area==='Feet'&&!support.has(c.id))
const anatomy=controls.filter(c=>c.kind==='shape'||c.group==='Sole')
const bendKeys=new Set(controls.filter(c=>/toe(Mtp|Ip|Dip)$/.test(c.id)).map(c=>c.id))
const digitKeys=new Set(controls.map(c=>c.id))
const detailKeys=new Set(footFields.map(c=>c.id))
const identityKeys=new Set(['version','left','right'])
const sideKeys=new Set(['digits','relax','detail'])
const restKeys=new Set(['enabled','curl','tip'])
const sides=['left','right']
function selected(side){
  if(side==='both')return sides
  if(!sides.includes(side))throw Error('Choose left, right or both feet.')
  return [side]
}
const invalid=()=>{throw Error('Invalid foot identity.')}
function checkKeys(record,allowed){
  if(!record||typeof record!=='object')invalid()
  const prototype=Object.getPrototypeOf(record)
  if(prototype!==Object.prototype&&prototype!==null)invalid()
  for(const key of Object.keys(record))if(!allowed.has(key))invalid()
}
const number=(value,min,max)=>Number.isFinite(value)?Math.min(max,Math.max(min,value)):0

function capture(state,side){
  const digits={},source=state.digits
  // Missing and zero bends have different meanings. A keyed zero overrides
  // inherited bends and explicitly locks this joint during airborne motion.
  for(const {id,min,max} of controls){
    const raw=source?.[side]?.[id]??source?.[id]
    if(Number.isFinite(raw))digits[id]=number(raw,min,max)
  }
  const detail=checkedFootDetail(state.look?.footDetail)[side]??null
  return {digits,relax:restProfile(source,side),detail}
}

// Single-side captures work on either foot. Signed digit controls use
// mirrored joint-local frames, so no angle negation is necessary.
export function captureFeet(state,side='both'){
  const [first,second]=selected(side)
  const left=capture(state,first)
  return {version:1,left,right:second?capture(state,second):structuredClone(left)}
}

function validateSide(input,side){
  checkKeys(input,sideKeys)
  const {digits,relax,detail}=input
  checkKeys(digits,digitKeys)
  for(const value of Object.values(digits))if(!Number.isFinite(value))invalid()
  checkKeys(relax,restKeys)
  if(typeof relax.enabled!=='boolean'||!Number.isFinite(relax.tip)||!Array.isArray(relax.curl)
    ||relax.curl.length!==5||!Array.from(relax.curl).every(Number.isFinite))invalid()
  if(detail!==null){
    checkKeys(detail,detailKeys)
    for(const value of Object.values(detail))if(!Number.isFinite(value))invalid()
  }
  return capture({digits:{[side]:{...digits,relax}},look:{footDetail:{[side]:detail}}},side)
}

export function validateFeet(identity){
  checkKeys(identity,identityKeys)
  if(identity.version!==1)throw Error('Unsupported foot identity version.')
  return {version:1,left:validateSide(identity.left,'left'),right:validateSide(identity.right,'right')}
}

export function applyFeet(state,identity,side='both',{pose=true}={}){
  const targets=selected(side)
  const preset=validateFeet(identity)
  for(const key of targets){
    const {digits,relax,detail}=preset[key]
    const local=state.digits[key]??={}
    // A legacy shared control also belongs to the other foot. An absent
    // value in the incoming data must override that shared value locally.
    for(const {id} of pose?controls:anatomy){
      if(digits[id]!=null)local[id]=digits[id]
      else if(state.digits[id]!=null)local[id]=0
      else delete local[id]
    }
    local.relax=relax
    if(detail){
      state.look.footDetail??={}
      state.look.footDetail[key]=detail
    }else if(state.look.footDetail){
      delete state.look.footDetail[key]
      if(!Object.keys(state.look.footDetail).length)delete state.look.footDetail
    }
  }
  return state
}

// Compare normalized library entries directly during inspector refresh.
// Do not serialize the project or materialize a second preset per card.
export function sameFeet(state,identity,side='both',{pose=true}={}){
  for(const key of selected(side)){
    const {digits,relax,detail}=identity[key]
    const local=state.digits?.[key]
    for(const {id,min,max} of pose?controls:anatomy){
      const shared=state.digits?.[id],raw=local?.[id]??shared
      if(number(raw,min,max)!==(digits[id]??0))return false
      if(bendKeys.has(id)&&Number.isFinite(raw)!==(digits[id]!=null||shared!=null))return false
    }
    const p=restProfile(state.digits,key)
    if(p.enabled!==relax.enabled||p.tip!==relax.tip||p.curl.some((v,i)=>v!==relax.curl[i]))return false
    const current=state.look?.footDetail?.[key]
    if(!!current!==!!detail)return false
    if(detail)for(const {id} of footFields){
      if((current[id]??sourceFootDetail[key][id])!==detail[id])return false
    }
  }
  return true
}
