import {applyLashSlot} from '../studio/material-slots.js'
import {lashColor} from './lash-color.js'
import * as T from 'three'
import {headAsset,lashTypes,lashDefaults} from './head-properties.js'
import epicTables from '../epic/tables.js'
const files=epicTables['portrait/head-textures.json']

// The same decoded pixel data may be used by two different viewports.
// Textures and shaders themselves are owned and disposed by the portrait.
const images=new Map()
let loading,ready=false
async function image(id){
  const [h,w]=files[id].shape
  const response=await fetch(headAsset(id+'.png'))
  if(!response.ok)throw Error('Missing head texture · '+id)
  const blob=await response.blob()
  const img=new Image()
  img.src=URL.createObjectURL(blob)
  try{await img.decode()}finally{URL.revokeObjectURL(img.src)}
  if(img.width!==w||img.height!==h)throw Error('Unexpected texture dimensions · '+id)
  return img
}
export async function prepareHeadMaterials(){
  if(typeof Image==='undefined')return
  if(!loading)loading=(async()=>{
    await Promise.all(lashTypes.slice(1).map(async id=>{
      images.set(id,await image(id))
    }))
    ready=true
  })().catch(e=>{loading=undefined;throw e})
  return loading
}
// LOD0 coverage is a linear single-channel mask. Store it as alpha too,
// so the same coverage is available to clients loading the GLB.
function coverage(id){
  const img=images.get(id),{width,height}=img
  const canvas=Object.assign(document.createElement('canvas'),{width,height})
  const c=canvas.getContext('2d')
  c.drawImage(img,0,0)
  const pixels=c.getImageData(0,0,width,height),d=pixels.data
  for(let i=0;i<d.length;i+=4){
    d[i+3]=d[i];d[i]=d[i+1]=d[i+2]=255
  }
  c.putImageData(pixels,0,0)
  const t=new T.CanvasTexture(canvas)
  t.anisotropy=8;t.name=id+' coverage'
  return t
}
export const hasHeadMaps=()=>ready
export function lashTint(settings,color){
  if(settings)color.fromArray(lashColor(settings))
}
export function lashCards(group,head,updatePositions){
  const {faces,vertex,uv}=head.layout.lashAtlas
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(vertex.length*3),3).setUsage(T.DynamicDrawUsage))
  g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(new T.BufferAttribute(faces,1))
  const mat=new T.MeshPhysicalMaterial({side:T.DoubleSide,depthWrite:false,transparent:true,alphaTest:.015,specularIntensity:.04})
  mat.name='Eyelash coverage'
  const obj=new T.Mesh(g,mat)
  obj.name='Eyelash cards';obj.visible=false
  obj.receiveShadow=true
  group.add(obj)
  let selected
  return {
    update(current,opts){
      const id=current?.lashStyle,s=opts?.creatorLashes||lashDefaults
      obj.visible=!!current&&!s.bEnableGrooms&&id!=='none'&&images.has(id)
      if(!obj.visible)return
      if(selected!==id){
        mat.map?.dispose()
        mat.map=coverage(id)
        mat.needsUpdate=true
        selected=id
      }
      mat.roughness=s.Roughness
      lashTint(s,mat.color)
      applyLashSlot(mat,opts??{})
      updatePositions(g,vertex,current.lashes)
    },
    dispose(){obj.removeFromParent();g.dispose();mat.map?.dispose();mat.dispose()}
  }
}
