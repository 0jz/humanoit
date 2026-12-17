import * as T from 'three'
import {createAnimeSurface} from './anime-surface.js'
import {createAnimeEyes} from './anime-eyes.js'
import {createAnimeMouth} from './anime-mouth.js'
import {eyeChannels} from './eye-motion.js'
import {extent,normals,smooth} from '../math/mesh.js'
import {HEAD} from '../head/archive.js'

// Use the same raw sliders for a static expression, eye preview and a
// sampled frame. The eye rig uses screen right, Creator uses subject right.
export function animeChannels(names,raw){
  const get=name=>raw[names.indexOf(name)]??0
  const pair=name=>(get(name+'L')+get(name+'R'))*.5
  const brow=side=>Math.max(get('browRaiseIn'+side),get('browRaiseOuter'+side))
  const lid=side=>Math.min(1,get('eyeBlink'+side)+get('eyeSquintInner'+side)*.45)
  return {blinkLeft:lid('L'),blinkRight:lid('R'),browLeft:brow('L'),browRight:brow('R'),
    lookX:pair('eyeLookLeft')-pair('eyeLookRight'),lookY:pair('eyeLookUp')-pair('eyeLookDown'),
    smile:pair('mouthCornerPull'),jawOpen:get('jawOpen'),
    pucker:Math.max(pair('mouthLipsPurseU'),pair('mouthFunnelU'))}
}

export function createAnimeRig(){
  const group=new T.Group()
  group.name='Anime face rig'
  const skin=new T.ShaderMaterial({
    uniforms:{skin:{value:new T.Color('#e7bbaa')}},
    vertexShader:`
      varying vec3 local,viewNormal;
      void main(){
        local=position;
        viewNormal=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform vec3 skin;
      varying vec3 local,viewNormal;
      void main(){
        vec3 n=normalize(viewNormal);
        float d=dot(n,normalize(vec3(-.42,.75,.56)));
        float k=.43*smoothstep(-.22,-.06,d)+.57*smoothstep(.06,.60,d);
        // Keep the small drawn marks legible over the nose and lips.
        float face=smoothstep(.11,.33,local.z)*(1.-smoothstep(.19,.36,abs(local.x)));
        k=mix(k,.96,.92*face);
        vec3 color=skin*mix(vec3(.76,.57,.54),vec3(1.29,1.38,1.33),k);
        vec2 cheek=(vec2(abs(local.x),local.y)-vec2(.226,.298))*vec2(8.,14.);
        color=mix(color,vec3(1.,.32,.26),.18*exp(-dot(cheek,cheek))*smoothstep(.05,.2,local.z));
        float rim=abs(n.z);
        float width=clamp(.10+.64*fwidth(rim),.12,.33);
        color=mix(vec3(.084,.039,.044),color,smoothstep(width-.1,width+.08,rim));
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const surface=createAnimeSurface(skin)
  const eyes=createAnimeEyes(surface.depth),mouth=createAnimeMouth(surface.depth)
  group.add(surface.group,eyes.group,mouth.group)
  let key
  function update(channels,color){
    if(color)skin.uniforms.skin.value.set(color)
    const next=JSON.stringify(channels)
    if(key===next)return
    surface.update(channels);eyes.update(channels);mouth.update(channels)
    key=next
  }
  function dispose(){
    eyes.dispose();mouth.dispose();surface.dispose();skin.dispose();group.removeFromParent()
  }
  update({})
  return {group,update,dispose}
}

export function animeAttachment(body){
  const rig=createAnimeRig(),id=body.jointNames.indexOf('head')
  const position=new T.Vector3(),q=new T.Quaternion()
  let rest,y,z,height,buffer,normal,eyes
  function update(m,look){
    if(m.restPositions!==rest){
      rest=m.restPositions
      y=m.restJoints[3*id+1]
      z=m.restJoints[3*id+2]
      height=(extent(rest)[1]-y)/.738
    }
    position.fromArray(m.joints,3*id)
    q.fromArray(m.restRotations,4*id).normalize().invert()
    rig.group.quaternion.fromArray(m.rotations,4*id).normalize().multiply(q)
    rig.group.scale.setScalar(height)
    rig.group.position.set(0,-.262,.054).multiplyScalar(height).applyQuaternion(rig.group.quaternion).add(position)
    eyes=null
    rig.update(animeChannels(body.head.rawControls,m.head.raw),look.skin)
  }
  function gaze(m,sample){
    const names=body.head.rawControls
    eyes??=eyeChannels(names,m.head.raw)
    const raw=sample?eyes(sample):m.head.raw
    rig.update(animeChannels(names,raw))
    return raw
  }
  // Keep the welded neck through the collar. Taper the hidden end into
  // the closed skull in a display buffer. The bind mesh, fitting samples
  // and the original face are never overwritten.
  function surface(m){
    buffer??=new Float32Array(m.positions.length)
    normal??=new Float32Array(m.normals.length)
    buffer.set(m.positions)
    for(let i=0;i<HEAD*3;i+=3){
      // The source chin lies below the ears. Start the taper sooner
      // in front of the throat so it stays inside even with an open jaw.
      const chin=smooth(.08,.26,(rest[i+2]-z)/height)
      const t=smooth(-.235,-.055,(rest[i+1]-y)/height+.104*chin)
      if(!t)continue
      buffer[i]+=(position.x-buffer[i])*t
      buffer[i+1]+=(position.y-buffer[i+1])*t
      buffer[i+2]+=(position.z-buffer[i+2])*t
    }
    normals(buffer,body.triangles,normal)
    normal.set(m.normals.subarray(HEAD*3),HEAD*3)
    return {positions:buffer,normals:normal}
  }
  return {...rig,gaze,surface,update}
}
