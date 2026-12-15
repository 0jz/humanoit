import * as T from 'three'
// Orthographic silhouette with exponential height rejection. Short and long
// kernels supply the hard contact and the much broader ambient shadow.
export function createFloor(renderer,scene,{closeUp=false}={}) {
  const side=closeUp?1.9:3.7,sz=closeUp?1536:768
  const rt=n=>new T.WebGLRenderTarget(n,n,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false})
  const source=rt(sz),tmp=rt(sz),tight=rt(sz),loose=rt(sz/2)
  const top=new T.OrthographicCamera(-side/2,side/2,side/2,-side/2,.01,5)
  top.position.set(0,3,0);top.up.set(0,0,-1);top.lookAt(0,0,0)
  const project=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,blending:T.CustomBlending,blendEquation:T.MaxEquation,
    blendSrc:T.OneFactor,blendDst:T.OneFactor,depthWrite:false,depthTest:false,
    vertexShader:`varying float h; void main(){
      vec4 w=modelMatrix*vec4(position,1.0);h=max(0.,w.y);
      gl_Position=projectionMatrix*viewMatrix*w;
    }`,
    fragmentShader:`varying float h;
      void main(){gl_FragColor=vec4(exp(-h*${closeUp?210:48}.),exp(-h*3.65),exp(-h*${closeUp?"22.0":"7.5"}),1.);}`
  })
  const sourceScene=new T.Scene(),caster=new T.Mesh(undefined,project)
  caster.frustumCulled=false;sourceScene.add(caster)
  const texCam=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const blur=new T.ShaderMaterial({
    uniforms:{image:{value:null},d:{value:new T.Vector2()}},
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform sampler2D image;uniform vec2 d;varying vec2 v;
    void main(){vec4 col=vec4(0.);float sum=0.;
      for(int i=-12;i<=12;i++){
        float x=float(i)/12.;float w=exp(-4.*x*x);
        col+=w*texture2D(image,v+x*d);
        sum+=w;
      }
      gl_FragColor=col/sum;
    }`
  })
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),blur)
  const surface=new T.ShaderMaterial({
    uniforms:{nearMap:{value:tight.texture},farMap:{value:loose.texture},deep:{value:1},guides:{value:1}},
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetUnits:1,
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v;uniform sampler2D nearMap,farMap;uniform float deep,guides;
      void main(){
        vec2 p=(v-.5)*${side};
        float r=length(p);
        vec3 t=texture2D(nearMap,v).rgb;
        vec3 f=texture2D(farMap,v).rgb;
        float shadow=clamp(${closeUp?".61*t.r+.19*t.b+.14*f.g":".84*t.r+.34*t.b+.59*f.g"},0.,.97);
        float glow=exp(-dot(p,p)*1.65);
        vec3 dark=mix(vec3(.62,.64,.71),vec3(.024,.028,.045),deep);
        vec3 lit=mix(vec3(.92,.94,.98),vec3(.71,.76,.84),deep);
        float a=exp(-dot(p,p)*mix(1.95,1.6,deep))*(.4+.36*deep);
        vec3 base=mix(dark,lit,glow);
        float grid=1.-smoothstep(0.,.6*fwidth(r)+.0005,abs(r-.676));
        float ring=guides*.22*grid;
        float opacity=1.-(1.-a)*(1.-ring)*(1.-shadow);
        vec3 result=mix(base,lit,ring/(ring+a+.00001));
        result=mix(result,vec3(.035,.035,.064),shadow/max(.0001,opacity));
        gl_FragColor=vec4(result,opacity*smoothstep(0.,.24,${closeUp?.91:1.8}-r));
      }`
  })
  const floor=new T.Mesh(new T.PlaneGeometry(side,side),surface)
  floor.rotation.x=-Math.PI/2;floor.position.y=closeUp?0:-.0015;floor.renderOrder=-2;scene.add(floor)
  function refresh(geometry) {
    caster.geometry=geometry
    const oldTarget=renderer.getRenderTarget(),alpha=renderer.getClearAlpha()
    const color=renderer.getClearColor(new T.Color())
    renderer.setClearColor(0,0);renderer.setRenderTarget(source);renderer.render(sourceScene,top)
    function pass(src,target,x,y){
      blur.uniforms.image.value=src.texture
      blur.uniforms.d.value.set(x/side,y/side)
      renderer.setRenderTarget(target);renderer.render(quad,texCam)
    }
    const near=closeUp?.007:.03,far=closeUp?.145:.278
    pass(source,tmp,near,0);pass(tmp,tight,0,near)
    pass(tight,tmp,far,0);pass(tmp,loose,0,far)
    renderer.setRenderTarget(oldTarget)
    renderer.setClearColor(color,alpha)
  }
  function destroy(){
    floor.removeFromParent()
    for(const obj of [floor.geometry,quad.geometry,project,blur,surface,tight,tmp,loose,source])obj.dispose()
  }
  return {floor,surface,refresh,destroy}
}
