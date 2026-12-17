import * as T from 'three'
import {buildDentition} from '../head/dentition.js'
import {jawMatrix} from '../head/dental-frame.js'
import {materialSlot} from '../studio/material-slots.js'
import {dentalDefaults} from './head-properties.js'

// The face rig animates the tongue and throat independently of the arches.
// Keep only their UV islands, never the crowns or gingiva from the DNA.
function oralCavity({toothUV,teeth}){
  const ids=[],index=[],map=new Map()
  for(let i=0;i<teeth.length;i+=3){
    const tri=teeth.subarray(i,i+3)
    if(tri.some(v=>toothUV[v*2+1]>=.6))continue
    for(const v of tri){
      if(!map.has(v)){map.set(v,ids.length);ids.push(v)}
      index.push(map.get(v))
    }
  }
  return {ids,index}
}

// Keep the portable vertex colors free of lighting. Restrict the studio
// lamps to the moving lip aperture in the viewport only.
function oralMaterial(){
  const mat=new T.MeshPhysicalMaterial({name:'Enamel and gums',vertexColors:true,roughness:.34,ior:1.54})
  const centre=new T.Vector3(),opening=new T.Vector2()
  mat.onBeforeCompile=p=>{
    p.uniforms.lipCentre={value:centre}
    p.uniforms.opening={value:opening}
    p.vertexShader='uniform vec3 lipCentre; varying vec3 localMouth;\n'+p.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nlocalMouth=position-lipCentre;')
    p.fragmentShader=`
      uniform mat4 modelViewMatrix;
      uniform vec2 opening;
      varying vec3 localMouth;
      float oralLight(vec3 dir){
        vec3 l=normalize((vec4(dir,0.)*modelViewMatrix).xyz);
        float travel=max(0.,-localMouth.z)/max(.0001,l.z);
        vec2 hit=localMouth.xy+travel*l.xy;
        return (1.-smoothstep(.55,1.45,length(hit/opening)))*smoothstep(.03,.4,l.z);
      }
    `+p.fragmentShader
      .replace('#include <lights_fragment_begin>',T.ShaderChunk.lights_fragment_begin
        .replace('getDirectionalLightInfo( directionalLight, directLight );',
          'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=oralLight(directLight.direction);'))
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        reflectedLight.indirectDiffuse*=mix(.12,.78,smoothstep(-.043,-.004,localMouth.z));`)
  }
  function light(a){
    const top=12104*3,low=12071*3,left=6135*3,right=12074*3
    centre.set((a[left]+a[right])/2,(a[top+1]+a[low+1])/2,(a[top+2]+a[low+2])*.35+(a[left+2]+a[right+2])*.15)
    opening.set(Math.max(.004,Math.abs(a[left]-a[right])*.54),Math.max(.002,Math.abs(a[top+1]-a[low+1])*.5-.003))
  }
  return {mat,light}
}

function finish(g,shape,mat,settings,slot){
  const s=settings??dentalDefaults
  const color=g.attributes.color,tint=new T.Color(slot?.color??0xffffff)
  const tooth=new T.Color().fromArray(s.TeethColor),gum=new T.Color().fromArray(s.GumColor)
  const plaque=new T.Color().fromArray(s.PlaqueColor),c=new T.Color(),gray=new T.Color()
  const white=s.Whiteness??0,tone=s.GumTone??0
  gum.multiply(new T.Color().lerp(tone<0?new T.Color(1.1,.45,.42):new T.Color(1.2,1.82,2),Math.abs(tone)))
  tooth.multiply(new T.Color().lerp(new T.Color(.81,.58,.36),Math.max(0,-white)))
  const strength=slot?.strength??0
  mat.roughness=T.MathUtils.lerp(.34,slot?.roughness??.34,strength)
  mat.specularIntensity=T.MathUtils.lerp(.42,slot?.specular??.42,strength)
  for(const {start,gums,end} of shape.arches){
    for(let v=start;v<end;v++){
      c.fromArray(shape.colors,v*3)
      if(v>=gums)c.multiply(gum)
      else{
        const shade=c.r
        if(white>0)c.lerp(gray.setRGB(shade,shade,shade),white).multiplyScalar(1+white*.42)
        c.multiply(tooth)
        if(s.PlaqueAmount>0){
          const amount=T.MathUtils.smoothstep(s.PlaqueAmount,Math.min(.94,shade*.76),1)
          c.r*=1+amount*(plaque.r-1);c.g*=1+amount*(plaque.g-1);c.b*=1+amount*(plaque.b-1)
        }
      }
      if(slot?.color)c.lerp(tint,strength)
      color.setXYZ(v,c.r,c.g,c.b)
    }
  }
  color.needsUpdate=true
}

export function dentition(group,head){
  const {mat,light}=oralMaterial(),cavity=oralCavity(head.layout)
  const mesh=new T.Mesh(new T.BufferGeometry(),mat)
  mesh.name='Teeth';mesh.receiveShadow=true;group.add(mesh)
  let key,appearance,shape,previous
  const p=new T.Vector3()
  function rebuild(current){
    const g=mesh.geometry
    shape=buildDentition(current.dentition)
    if(g.index)return
    const offset=shape.positions.length/3,n=offset+cavity.ids.length
    const positions=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage)
    g.setAttribute('position',positions)
    const colors=new T.BufferAttribute(new Float32Array(n*3),3)
    g.setAttribute('color',colors)
    for(const [i,id] of cavity.ids.entries()){
      const tongue=current.layout.toothUV[2*id+1]>.4
      colors.setXYZ(offset+i,...(tongue?[.24,.046,.044]:[.047,.006,.007]))
    }
    g.setIndex([...shape.indices,...cavity.index.map(i=>offset+i)])
    g.userData.dental={arches:shape.arches,cavity:cavity.ids}
  }
  return {
    update(current,look={}){
      if(!current)return
      const next=JSON.stringify(current.dentition??{})
      const slot=materialSlot(look,'Teeth'),style=JSON.stringify([look.creatorDental,slot])
      const g=mesh.geometry
      if(next!==key){rebuild(current);key=next;previous=appearance=undefined}
      if(style!==appearance){finish(g,shape,mat,look.creatorDental,slot);appearance=style}
      light(current.anchor)
      if(previous===current.teeth)return
      previous=current.teeth
      const dst=g.attributes.position.array
      for(const [i,{start,end}] of shape.arches.entries()){
        const m=jawMatrix(current.layout.jaws[i],current.teeth)
        for(let j=start*3;j<end*3;j+=3)p.fromArray(shape.positions,j).applyMatrix4(m).toArray(dst,j)
      }
      let k=shape.positions.length
      for(const id of cavity.ids){p.fromArray(current.teeth,id*3).toArray(dst,k);k+=3}
      g.attributes.position.needsUpdate=true
      g.computeVertexNormals();g.computeBoundingSphere()
      if(g.boundingBox)g.computeBoundingBox()
    },
    dispose(){mesh.removeFromParent();mesh.geometry.dispose();mat.dispose()}
  }
}
