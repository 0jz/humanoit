import * as T from 'three'
import {lerp,sat} from './surface.js'

// Head-local dimensions, expressed in head heights. Each eye has its own
// curved aperture. Gaze moves the iris behind the lid, without stretching
// the pupil or changing the shape of its reflections as the lid closes.
const center=.18,level=.409,radius=.089
const steps=48,bands=12
function eyeMaterial(side){
  return new T.ShaderMaterial({
    name:'Violet iris and sclera',
    uniforms:{gaze:{value:new T.Vector2()},side:{value:side}},
    side:T.DoubleSide,toneMapped:false,
    vertexShader:`
      attribute float opening;
      varying vec2 localEye;
      varying float lid;
      void main(){
        lid=opening;
        localEye=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform vec2 gaze;
      uniform float side;
      varying vec2 localEye;
      varying float lid;
      float oval(vec2 uv,vec2 size){
        float r=length(uv/size);
        float aa=max(.015,.55*fwidth(r));
        return 1.-smoothstep(1.-aa,1.+aa,r);
      }
      void main(){
        vec2 p=(localEye-vec2(-.075,.035)-gaze)/vec2(.611,.779);
        float r=length(p);
        float light=smoothstep(-.42,.89,-p.y);
        vec3 iris=mix(vec3(.047,.021,.047),vec3(.746,.476,.652),light);
        iris+=vec3(.014,.008,.069)*smoothstep(.15,.65,abs(p.x));
        float pupil=oval(p+vec2(0.,.008),vec2(.300,.395));
        iris=mix(iris,vec3(.028,.009,.044),pupil*.71);
        // Soft lower crescent, dark limbal ring and a cool upper lid shadow.
        iris+=vec3(.108,.083,.071)*exp(-85.*pow(abs(r-.69),2.))*smoothstep(.36,.78,-p.y);
        vec3 ring=mix(vec3(.040,.015,.029),vec3(.19,.079,.09),light);
        iris=mix(ring,iris,oval(p,vec2(.868,.895)));
        vec3 white=mix(vec3(.99,.91,.92),vec3(.59,.48,.54),smoothstep(.40,1.,lid));
        vec3 color=mix(white,iris,oval(p,vec2(1.)));
        color*=1.-.42*smoothstep(.79,1.,lid);
        // Both eyes catch the key on the same side of the face.
        vec2 glint=vec2(p.x*side,p.y);
        float key=oval(glint-vec2(-.545,.274),vec2(.213,.174));
        float fill=oval(glint-vec2(.462,-.476),vec2(.089,.059));
        color=mix(color,vec3(1.,.966,1.),max(key,.70*fill));
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`
  })
}

function grid(count,bands,material,name){
  const geometry=new T.BufferGeometry(),indices=[]
  const stride=bands+1
  const position=new T.BufferAttribute(new Float32Array((count+1)*stride*3),3)
  position.setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',position)
  for(let i=0;i<count;i++)for(let j=0;j<bands;j++){
    const k=i*stride+j
    indices.push(k,k+stride,k+1,k+1,k+stride,k+stride+1)
  }
  geometry.setIndex(indices)
  const mesh=new T.Mesh(geometry,material)
  mesh.name=name
  return mesh
}

function eye(group,side,depth,inks){
  const label=side===1?'Left':'Right'
  const material=eyeMaterial(side)
  const iris=grid(steps,bands,material,label+' eye')
  group.add(iris)
  const vertices=iris.geometry.attributes.position
  const uv=new T.BufferAttribute(new Float32Array(vertices.count*2),2)
  const opening=new T.BufferAttribute(new Float32Array(vertices.count),1)
  iris.geometry.setAttribute('uv',uv)
  iris.geometry.setAttribute('opening',opening)
  for(let i=0;i<vertices.count;i++)opening.setX(i,(i%(bands+1))/bands)

  // Use the same depth function for lids and cornea. The latter recedes
  // into the outline so a lowered lid never cuts through the iris.
  function put(attr,k,u,v,offset){
    const x=side*(center+radius*u),y=level+radius*v
    attr.setXYZ(k,x,y,depth(x,y)+offset)
  }
  function commit(mesh){
    mesh.geometry.attributes.position.needsUpdate=true
    mesh.geometry.computeBoundingSphere()
  }
  function line(name,ink,offset){
    const mesh=grid(steps,1,ink,label+' '+name)
    group.add(mesh)
    const attr=mesh.geometry.attributes.position
    return curve=>{
      let prev=curve(0),p=prev
      for(let i=0;i<=steps;i++){
        const next=curve(Math.min(1,(i+1)/steps))
        const dx=next[0]-prev[0],dy=next[1]-prev[1]
        const scale=.5*p[2]/Math.max(1e-6,Math.hypot(dx,dy))
        put(attr,2*i,p[0]+dy*scale,p[1]-dx*scale,offset)
        put(attr,2*i+1,p[0]-dy*scale,p[1]+dx*scale,offset)
        prev=p;p=next
      }
      commit(mesh)
    }
  }
  const lid=line('upper lid',inks.lash,.012)
  const wing=line('lash wing',inks.lash,.011)
  const flick=line('outer lash',inks.lash,.011)
  const fold=line('lid crease',inks.crease,.006)
  const brow=line('brow',inks.brow,.006)
  let lastBlink,lastRaise,lastSmile
  return channels=>{
    const blink=sat(channels['blink'+label]??0)
    const raise=sat(channels['brow'+label]??0),smile=sat(channels.smile??0)
    const gaze=material.uniforms.gaze.value
    gaze.set(side*T.MathUtils.clamp(channels.lookX??0,-1,1)*.38,T.MathUtils.clamp(channels.lookY??0,-1,1)*.31)
    if(lastBlink===blink&&lastRaise===raise&&lastSmile===smile)return
    lastBlink=blink;lastRaise=raise;lastSmile=smile
    const arch=t=>Math.pow(Math.sin(Math.PI*t),.645)
    const closed=t=>arch(t)*(-.285+smile*.52)
    const top=t=>lerp(arch(t)*(.546+.149*(t-.5)),closed(t),blink)
    const bottom=t=>lerp(arch(t)*(-.718+smile*.247),closed(t),blink)
    iris.visible=blink<.999
    if(iris.visible){
      for(let i=0;i<=steps;i++){
        const t=i/steps,u=2*t-1,low=bottom(t),high=top(t)
        for(let j=0;j<=bands;j++){
          const f=j/bands,k=i*(bands+1)+j,v=lerp(low,high,f)
          put(vertices,k,u,v,.006+.003*(1-u*u)*4*f*(1-f))
          uv.setXY(k,u,v)
        }
      }
      uv.needsUpdate=true
      commit(iris)
    }
    // Continue around the outer corner in one ribbon. The denser
    // samples near the turn give both edges a common tangent.
    lid(f=>{
      if(f>.75){
        const u=(f-.75)*4,t=u*u
        return [1-.254*t,bottom(1-.127*t),.274*(1-.25*blink)*(1-u)]
      }
      const t=1-(1-f/.75)**2
      const width=(.109+.165*t)*Math.min(1,t*5)*(1-.25*blink)
      return [2*t-1,top(t)+width*.28*(1-t*t*t),width]
    })
    const wingBase=top(.912)
    wing(t=>[.824+.487*t,wingBase+.011-.264*t+.177*t*t,.186*(1-t)*(1-.35*blink)])
    const flickBase=top(.801)
    flick(t=>[.602+.488*t,flickBase+.012+.142*t*t,.162*(1-t)])
    fold(t=>[1.17*t-.93,.641+.241*t-.221*t*t+.231*Math.sin(Math.PI*t)-.29*blink,.047*arch(t)])
    brow(t=>[-1.062+t*2.26,1.452+.233*Math.pow(Math.sin(Math.PI*t),.825)+raise*(.27-.08*t),
      .139*arch(t)*(1.56-1.25*t)])
  }
}

export function createAnimeEyes(depth){
  const group=new T.Group()
  group.name='Anime eyes'
  const ink=color=>new T.MeshBasicMaterial({color,side:T.DoubleSide,toneMapped:false})
  const inks={lash:ink(0x43252a),crease:ink(0xbd9282),brow:ink(0x674539)}
  const eyes=[eye(group,1,depth,inks),eye(group,-1,depth,inks)]
  function update(channels={}){
    for(const apply of eyes)apply(channels)
  }
  function dispose(){
    const materials=new Set()
    for(const child of group.children){
      child.geometry.dispose()
      materials.add(child.material)
    }
    for(const material of materials)material.dispose()
    group.removeFromParent()
    group.clear()
  }
  update()
  return {group,update,dispose}
}
