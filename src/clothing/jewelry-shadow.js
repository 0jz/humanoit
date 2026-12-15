import {CanvasTexture,Matrix4,RepeatWrapping} from 'three'
import {jewelryPattern} from './jewelry-design.js'

// The studio shadow bias is larger than the metal's thickness. Project a
// soft contact mask from the same pattern, without baking it into the skin.
function contactMap(designs){
  const canvas=document.createElement('canvas'),size=designs.length>16?128:256
  canvas.width=1024
  canvas.height=size*designs.length
  const c=canvas.getContext('2d')
  c.strokeStyle='white'
  for(const [i,design] of designs.entries()){
    c.save()
    c.beginPath()
    c.rect(0,i*size,canvas.width,size)
    c.clip()
    c.setTransform(canvas.width/(168*Math.PI),0,0,-size/168,canvas.width/2,size*(i+.5))
    jewelryPattern(design,(path,width,closed)=>{
      c.beginPath()
      for(const [x,y] of path)c.lineTo(x,y)
      if(closed)c.closePath()
      for(const [extra,strength] of [[13,.035],[10,.07],[8,.12],[6,.18],[4,.24],[2,.38],[0,1]]){
        c.lineWidth=width+extra
        c.globalAlpha=strength
        c.stroke()
      }
    })
    c.restore()
  }
  const map=new CanvasTexture(canvas)
  map.wrapS=RepeatWrapping
  map.flipY=false
  return map
}
export function jewelryShadows(material){
  const count={value:0},transforms={value:[]},mask={value:null}
  const inverse=new Matrix4(),rows={value:1}
  let keys=[]
  material.addEventListener('dispose',()=>mask.value?.dispose())
  function update(group){
    // Only worn designs occupy atlas space, including multiple saved revisions.
    const atlas=new Map(),designs=[]
    let i=0
    for(const layer of group.children){
      const key=layer.accessoryKey
      if(!layer.visible||!key)continue
      if(!atlas.has(key)){
        atlas.set(key,designs.length)
        designs.push(layer.accessoryPattern)
      }
      for(const mesh of layer.children){
        const m=transforms.value[i]??=new Matrix4()
        m.multiplyMatrices(mesh.projection,inverse.copy(mesh.matrix).invert())
        // Keep the unused homogeneous row for mask offset and attenuation.
        m.elements[3]=atlas.get(key)
        m.elements[7]=mesh.contactShade
        i++
      }
    }
    count.value=i
    if(keys.length!==designs.length||keys.some((key,j)=>atlas.get(key)!==j)){
      keys=[...atlas.keys()]
      rows.value=designs.length||1
      mask.value?.dispose()
      mask.value=i?contactMap(designs):null
    }
    const slots=material.defines.JEWELRY_SLOTS??0
    if(i>slots||!i&&slots){
      if(i){
        const n=2**Math.ceil(Math.log2(i))
        material.defines.JEWELRY_SLOTS=n
        while(transforms.value.length<n)transforms.value.push(new Matrix4())
      }else delete material.defines.JEWELRY_SLOTS
      material.needsUpdate=true
    }
  }
  function compile(shader){
    if(!material.defines.JEWELRY_SLOTS)return
    Object.assign(shader.uniforms,{jewelryCount:count,jewelryToLocal:transforms,jewelryMask:mask,jewelryRows:rows})
    shader.vertexShader='varying vec3 wearPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nwearPosition=position;')
    shader.fragmentShader=`
      varying vec3 wearPosition;
      uniform int jewelryCount;
      uniform float jewelryRows;
      uniform mat4 jewelryToLocal[JEWELRY_SLOTS];
      uniform sampler2D jewelryMask;
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float shadeMetal=0.;
      for(int j=0;j<jewelryCount;j++){
        mat4 m=jewelryToLocal[j];
        vec3 p=(m*vec4(wearPosition,1.)).xyz;
        if(abs(p.y)>.92 || dot(p.xz,p.xz)>1.75)continue;
        vec2 uv=vec2(.5+atan(p.x,p.z)/6.2831853,(m[0].w+.5-p.y*.5)/jewelryRows);
        float shadow=textureLod(jewelryMask,uv,0.).a*m[1].w;
        shadeMetal=max(shadeMetal,shadow*(1.-smoothstep(1.13,1.32,length(p.xz))));
      }
      outgoingLight*=1.-shadeMetal;
      #include <opaque_fragment>
    `)
  }
  return {update,compile}
}
