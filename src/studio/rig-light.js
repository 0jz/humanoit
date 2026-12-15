import * as T from 'three'
import {closeLight,lightSetting,tintKey,tintLamp,tintAmbient} from './close-light.js'
const keyOffset=new T.Vector3(-2.45,3.2,3.25)
const rimOffset=new T.Vector3(2.2,1.4,-3.3)
const elevation=v=>T.MathUtils.radToDeg(Math.atan2(v.y,Math.hypot(v.x,v.z)))
export const defaultKeyElevation=elevation(keyOffset)
export const defaultRimElevation=elevation(rimOffset)
// Rotate a lamp about its target. Keeping the radius fixed preserves
// shadow clipping distances when switching from studio to frontal light.
function lightVector(out,offset,rotation,height){
  out.copy(offset)
  if(Number.isFinite(height)){
    const angle=T.MathUtils.degToRad(height)
    const radius=offset.length()
    out.y=0
    out.setLength(radius*Math.cos(angle))
    out.y=radius*Math.sin(angle)
  }
  return out.applyAxisAngle(T.Object3D.DEFAULT_UP,(rotation||0)*Math.PI/180)
}
export function keyVector(out,settings={}){
  const height=Number.isFinite(settings.keyElevation)?T.MathUtils.clamp(settings.keyElevation,-30,80):undefined
  return lightVector(out,keyOffset,settings.lightAngle,height)
}
export const moods={
  nocturne:{name:'Nocturne',bg:'radial-gradient(ellipse at 48% 41%, #384252 0%, #262d39 38%, #171b24 76%, #13151e 100%)',hemi:[0xeceeff,0xffece9,1.31],key:[0xfff4ea,2.38],fill:[0xd0defd,.82],edge:[0xb6e9ff,3.43],back:[0xffece7,2.2],deep:1},
  daylight:{name:'Daylight',bg:'radial-gradient(ellipse at 48% 38%,#fafafb,#e6e8ed 68%,#d6d8df 100%)',hemi:[0xfffcff,0xffede8,1.75],key:[0xfff1e8,2.3],fill:[0xe3f1ff,.38],edge:[0xfff6fa,2.2],back:[0xf1f3ff,1.1],deep:0},
  sand:{name:'Sienna',bg:'radial-gradient(ellipse at 45% 43%,#f0dbc7,#d3af9a 75%,#b89481 100%)',hemi:[0xffede8,0xffd1bb,1.5],key:[0xffe3ca,2.8],fill:[0xc3d6ff,.59],edge:[0xffede2,3.4],back:[0xffe7d8,1.7],deep:.2},
  graphite:{name:'Carbon',bg:'radial-gradient(ellipse at 49% 61%,#242731,#0e1017 65%,#08090e 100%)',hemi:[0xc7cce3,0xffeeea,1.09],key:[0xfff9ef,2],fill:[0xc7dcff,.62],edge:[0x8ecbff,4.25],back:[0xffd8b6,3.2],deep:1}
}
export function makeLight(scene){
  const hemi=new T.HemisphereLight();scene.add(hemi)
  function light(x,y,z){
    const l=new T.DirectionalLight()
    l.position.set(x,y,z)
    l.target.position.set(0,1,0)
    scene.add(l,l.target)
    return l
  }
  const key=light(keyOffset.x,keyOffset.y+1,keyOffset.z),fill=light(3.4,1.9,2.85)
  const edge=light(rimOffset.x,rimOffset.y+1,rimOffset.z),back=light(-2,3,-2.9)
  key.castShadow=true
  Object.assign(key.shadow.camera,{left:-1.4,right:1.4,bottom:-1.45,top:1.45,near:.1,far:10})
  key.shadow.mapSize.set(2048,2048);key.shadow.normalBias=.00195;key.shadow.bias=-.000115
  const closeKey=closeLight(scene,key),closeFill=closeLight(scene,fill,'fill')
  const defaults=[key,fill,edge,back].map(l=>l.position.clone())
  function setMood(name='nocturne',settings={}) {
    const m=moods[name]||moods.nocturne
    const exposure=2**(settings.exposure||0)
    const independent=settings.rimIndependent===true
    const rim=independent?lightSetting(settings,'rimPower',100):settings.edgePower
    const gain=[settings.keyPower,settings.fillPower,rim,settings.edgePower]
    const ambient=Number.isFinite(settings.ambientPower)?T.MathUtils.clamp(settings.ambientPower,0,200)*.01:1
    // Change occluded key light independently of the fill and ambient terms.
    key.shadow.intensity=Number.isFinite(settings.keyShadow)?T.MathUtils.clamp(settings.keyShadow,0,100)*.01:.76
    hemi.color.set(m.hemi[0]);hemi.groundColor.set(m.hemi[1]);hemi.intensity=m.hemi[2]*exposure*ambient
    tintAmbient(hemi,settings)
    for(const [i,[l,v]] of [[key,m.key],[fill,m.fill],[edge,m.edge],[back,m.back]].entries()){
      l.color.set(v[0]);l.intensity=v[1]*(gain[i]??100)*.01*exposure
      if(l===key){
        keyVector(l.position,settings).add(l.target.position)
        tintKey(key,settings)
      }else if(l===fill&&settings.fillSpot===true){
        // A close fill holds its own aim and direction as the key rotates.
        keyVector(l.position,{
          lightAngle:Number.isFinite(settings.fillAngle)?settings.fillAngle:45,
          keyElevation:Number.isFinite(settings.fillElevation)?settings.fillElevation:25
        }).add(l.target.position)
      }else if(l===edge&&independent){
        // Detach the existing rim from the rig. The backlight stays linked.
        lightVector(l.position,rimOffset,lightSetting(settings,'rimAngle',0),
          lightSetting(settings,'rimElevation',defaultRimElevation)).add(l.target.position)
        tintLamp(l,settings.rimColor)
      }else l.position.copy(defaults[i]).applyAxisAngle(T.Object3D.DEFAULT_UP,(settings.lightAngle||0)*Math.PI/180)
    }
    tintLamp(fill,settings.fillColor)
    closeKey.update(settings)
    closeFill.update(settings)
    return m
  }
  setMood()
  return {setMood,hemi,key,fill,edge,back,
    get activeKey(){return closeKey.light},
    get activeFill(){return closeFill.light},
    dispose(){closeKey.dispose();closeFill.dispose();key.shadow.dispose()}}
}
