import {MathUtils,Vector3,Vector4} from 'three'

// A compact studio reflection for polished plates. Each source is an
// elliptical Gaussian in world directions. It affects the dielectric lobes
// only, so the diffuse bed still receives the shadow of the finger above it.
// No environment texture, camera coordinates or extra shadow samplers.
const functions=count=>`
uniform vec4 polishCards[${count}];
vec3 polishRadiance(vec3 V,vec3 N,float roughness){
  vec3 R=inverseTransformDirection(reflect(-V,N),viewMatrix);
  vec3 dx=dFdx(R),dy=dFdy(R);
  float width=1.38*roughness*roughness;
  float energy=0.;
  for(int i=0;i<${count};i+=3){
    vec4 source=polishCards[i],x=polishCards[i+1],y=polishCards[i+2];
    float cosine=dot(R,source.xyz);
    if(cosine<=0.)continue;
    vec2 delta=vec2(dot(R,x.xyz),dot(R,y.xyz));
    vec2 u=vec2(dot(dx,x.xyz),dot(dx,y.xyz));
    vec2 v=vec2(dot(dy,x.xyz),dot(dy,y.xyz));
    vec2 radius=vec2(x.w,y.w);
    // Convolve the lobe and the pixel footprint with the source. Keep
    // integrated power stable when a reflection is smaller than a pixel.
    vec2 variance=radius*radius+width*width+(u*u+v*v)/12.;
    float peak=radius.x*radius.y*inversesqrt(variance.x*variance.y);
    energy+=source.w*smoothstep(0.,.35,cosine)*peak*exp(-.5*dot(delta*delta,1./variance));
  }
  return vec3(.92,.96,1.)*energy;
}
`
// The card convolution for fingernails incorporates the actual pixel
// footprint. Avoid adding a second blur from Three's environment-map LOD.
const response=(base,coat,coverage='')=>`
reflectedLight.indirectSpecular+=${coverage}polishRadiance(geometryViewDir,geometryNormal,${base})
  *EnvironmentBRDF(geometryNormal,geometryViewDir,material.specularColor,material.specularF90,material.roughness);
#ifdef USE_CLEARCOAT
clearcoatSpecularIndirect+=polishRadiance(geometryViewDir,geometryClearcoatNormal,${coat})
  *EnvironmentBRDF(geometryClearcoatNormal,geometryViewDir,material.clearcoatF0,material.clearcoatF90,material.clearcoatRoughness);
#endif
`
const rad=MathUtils.degToRad
const valid=(x,min,max,def)=>Number.isFinite(x)?MathUtils.clamp(x,min,max):def

// The ten enamel materials of a pair share a uniform, including when the
// two sides have different pigments. A moving lamp never rebuilds a nail.
export function enamelLight({fingers=false}={}){
  const lighting=fingers
    ?'if(polishCards[0].w>0.){'+response('max(.0525,material.roughness-geometryRoughness)','max(.0525,material.clearcoatRoughness-geometryRoughness)','(1.-foldWeight)*')+'}'
    :response('material.roughness','material.clearcoatRoughness')
  const cards={value:Array.from({length:fingers?15:12},()=>new Vector4())}
  const basePrograms=new WeakMap()
  const axis=new Vector3(),right=new Vector3(),up=new Vector3(),pitch=new Vector3()
  let enabled=false,previous
  function compile(shader){
    shader.uniforms.polishCards=cards
    const end='#include <lights_fragment_end>'
    shader.fragmentShader=shader.fragmentShader
      .replace('void main() {',functions(cards.value.length)+'\nvoid main() {')
      .replace(end,end+'\n'+lighting)
  }
  return function update(look,plates){
    const power=valid(look.polishPower,0,200,0)*.01*2**valid(look.exposure,-8,8,0)
    // A finger already uses the film program. Keep its uniform set stable
    // at zero power, or a cached variant can restore a stale lamp array.
    const needed=fingers||power>0
    if(enabled!==needed){
      enabled=needed
      for(const {enamel,film} of plates){
        if(film)enamel.onBeforeCompile=shader=>{film.compile(shader);compile(shader)}
        else if(enabled){
          // The toe plate already shades its own folds. Keep that contact
          // term while reflections are active and on return to zero.
          const base=Object.hasOwn(enamel,'onBeforeCompile')&&enamel.onBeforeCompile
          if(base)basePrograms.set(enamel,base)
          enamel.onBeforeCompile=base?shader=>{base(shader);compile(shader)}:compile
        }else if(basePrograms.has(enamel)){
          enamel.onBeforeCompile=basePrograms.get(enamel)
          basePrograms.delete(enamel)
        }else delete enamel.onBeforeCompile
        enamel.needsUpdate=true
      }
    }
    if(!enabled)return
    const angle=valid(look.polishAngle,-180,180,0)
    const elevation=valid(look.polishElevation,-80,80,28)
    const size=valid(look.polishSize,45,180,100)*.01
    const strip=fingers&&look.polishStrip===true
    if(previous&&previous[0]===power&&previous[1]===angle&&previous[2]===elevation&&
       previous[3]===size&&previous[4]===strip)return
    previous=[power,angle,elevation,size,strip]
    if(strip)pitch.set(Math.cos(rad(angle)),0,-Math.sin(rad(angle)))
    function panel(i,az,el,w,h,radiance,roll=0){
      axis.setFromSphericalCoords(1,rad(90-el),rad(az+angle))
      right.set(0,1,0).cross(axis).normalize().applyAxisAngle(axis,rad(roll))
      if(strip){
        // Tilt the entire array about the key's horizontal axis so the
        // separation and roll of the strip stay fixed even over the poles.
        axis.applyAxisAngle(pitch,-rad(elevation))
        right.applyAxisAngle(pitch,-rad(elevation))
        w*=size;h*=size;radiance/=size*size
      }
      up.crossVectors(axis,right)
      cards.value[i].set(...axis,power*radiance)
      cards.value[i+1].set(...right,Math.sin(rad(w)))
      cards.value[i+2].set(...up,Math.sin(rad(h)))
    }
    if(strip){
      // Compact key, thin lateral strip and softer wall, floor and ceiling
      // returns. All directions are local to the key, shared by both hands.
      panel(0,0,0,5.5,4.4,80,-34)
      panel(3,55.5,22.5,6.4,1,30,-14)
      panel(6,-56,-21,24,8,2.2,4.5)
      panel(9,-120.5,-70.5,20,6.8,1.46,27.5)
      panel(12,-71,69,12,4,4.5,10)
      return
    }
    if(fingers){
      // Two catchlights, a wide softbox and a dim lower reflection.
      panel(0,0,elevation,8*size,17.5*size,29/(size*size),20)
      panel(3,55,29,6.7*size,5*size,9/(size*size),-17)
      panel(6,-49,-17,24,8,2.2,10)
      panel(9,-97,-73,20,6.8,1.46,47)
      // Clear the unused fifth direction when returning from the strip.
      for(let i=12;i<15;i++)cards.value[i].set(0,0,0,0)
      return
    }
    // A rectangular catchlight and three broader, dimmer bounce cards.
    panel(0,0,elevation,7*size,11*size,26/(size*size),-30)
    panel(3,-60,9,16,14,1.2)
    panel(6,-107,-51,19,18,.63)
    panel(9,5,-22,19,7.5,1.8,-14)
  }
}
