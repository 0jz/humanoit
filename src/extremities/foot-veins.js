// Reference coordinates (mm) unroll the instep toward the front of the ankle.
// The arch is a collector between marginal veins. Tributaries approach between
// metatarsals. The proximal network reconnects instead of recursively forking.
// https://www.ncbi.nlm.nih.gov/sites/books/NBK542295/
const medial=[116,96],first=[138,118],second=[154,106],third=[172,105],lateral=[183,84]
const inner=[106,64],outer=[168,50],fork=[136,82],high=[128,54]
const web1=[143,137],web2=[166,132],web3=[182,125],web4=[193,109]

// Each knot carries width and superficial visibility. Shared locations keep
// tributaries attached when the arch shifts or the character is mirrored.
// Each vector gives visibility at the original, swept, lateral and double
// arch settings. Blend whole paths, with shared junctions in the same chart.
// Fine paths form a separate layer so they can be suppressed on soft skin.
const route=(visibility,points,fine=false)=>({visibility,points,fine})
// The swept layout has a single visible stem. Its uneven forks
// emerge gradually between the long extensor tendons. The transverse
// drainage is buried, so no closed ring is visible over the ball.
const split=[148,27],drain=[155,54],twig=[169,85],innerSplit=[144,75],upstream=[143,48]
const lateralFork=[163,78],inlet=[154,31]
export const footVeinPaths=[
  route([0,1,0,0],[[[121,-29],1.67,0],[[134,6],1.71,.17],[[143,18],1.91,.45],
    [split,1.98,.68],[upstream,1.88,.68],[[144,64],1.85,.55],[innerSplit,1.72,.74],
    [[138,96],1.46,.58],[first,1.29,.20],[web1,.89,0]]),
  route([0,1,0,0],[[split,1.58,.51],[[157,42],1.59,.84],[drain,1.52,.82],
    [[163,68],1.46,.78],[twig,1.39,.69],[[178,108],1.25,.57],[[179,134],.82,0]]),
  route([0,1,0,0],[[innerSplit,1.24,.39],[[134,86],1.32,.47],[[122,99],1.17,.35],[[119,120],.83,0]],true),
  route([0,1,0,0],[[drain,1.24,.45],[[154,81],1.17,.45],[[159,111],.79,0]],true),
  route([0,1,0,0],[[twig,.99,.41],[[180,93],.93,.49],[[193,104],.67,0]],true),
  route([0,1,0,0],[[upstream,1.36,.44],[[135,60],1.29,.44],[[121,66],1.21,.43],[[107,83],.87,0]],true),
  // A second silhouette follows the lateral edge. One longer diagonal
  // tributary crosses the dorsum before fading near the second ray.
  route([0,0,1,0],[[[141,-23],1.78,0],[inlet,1.84,.72],[outer,1.78,.90],
    [lateralFork,1.54,.76],[[174,100],1.47,.62],[web4,1.16,.25],[[199,129],.8,0]]),
  route([0,0,1,0],[[lateralFork,1.43,.77],[[151,92],1.46,.59],
    [[144,112],1.29,.51],[[148,140],.85,0]]),
  route([0,0,1,0],[[inlet,1.06,.51],[[145,61],1.02,.35],[[128,88],.75,0]],true),
  route([0,0,1,0],[[outer,1.26,.55],[[177,75],1.11,.4],[[191,92],.79,0]],true),
  // Anterior ankle, medial margin, dorsal arch and outer return.
  route([1,0,0,1],[[[102,-24],2.45,0],[[104,21],2.34,.64],[inner,2.18,.95],[medial,2.25,.79],
    [first,1.81,.74],[second,1.5,.31],[third,1.6,.58],[lateral,1.77,.8],
    [outer,2.14,.78],[[158,6],2.05,.31],[[154,-24],1.89,0]]),
  // A loose proximal connection and a finer returning loop.
  route([1,0,0,.81],[[inner,1.52,.78],[high,1.5,.61],[fork,1.67,.88],[second,1.41,.42]]),
  route([1,0,0,.2],[[fork,1.12,.55],[[148,72],1.04,.35],[outer,1.22,.42]],true),
  route([1,0,0,.6],[[high,1.29,.46],[[124,33],1.08,.5],[[111,3],.86,0]],true),
  // Irregular metatarsal passages and their short digital tributaries.
  route([1,0,0,.81],[[first,1.21,.6],[web1,1.13,.46],[[152,168],.76,0]]),
  route([1,0,0,.3],[[web1,.74,.34],[[135,158],.52,0]],true),
  route([1,0,0,1],[[second,1.09,.48],[web2,.95,.55],[[172,160],.67,0]]),
  route([1,0,0,1],[[web2,.68,.35],[[158,154],.49,0]],true),
  route([1,0,0,.71],[[third,.98,.44],[web3,.87,.36],[[190,145],.53,0]]),
  route([1,0,0,.8],[[lateral,1.19,.61],[web4,1.06,.42],[[198,133],.67,0]]),
  route([1,0,0,.48],[[web4,.75,.32],[web3,.81,.3]],true),
  route([1,0,0,.19],[[web3,.62,.23],[[176,147],.49,0]],true),
  route([1,0,0,.37],[[inner,1.17,.56],[[124,79],.96,.41],[fork,1.18,.38]],true),
  route([1,0,0,.61],[[outer,1.33,.44],[[159,36],1.14,.53],[[149,18],.86,.38],[[137,-12],.61,0]],true),
  route([1,0,0,.86],[[medial,1.56,.63],[[111,123],1.34,.46],[[122,161],.83,0]]),
  // A more direct drain on either side of the instep, and an alternate
  // transverse collector proximal to the usual arch. Ends join existing knots.
  route([0,0,0,.18],[[high,1.53,.71],[[131,74],1.77,.85],[[129,96],1.75,.79],[first,1.42,.64]]),
  route([0,0,0,.24],[[outer,1.65,.64],[[163,68],1.57,.83],[[166,85],1.48,.79],[third,1.26,.49]]),
  route([0,0,0,1],[[medial,1.21,.56],[fork,1.32,.64],[[161,88],1.25,.77],[lateral,1.42,.51]]),
  route([0,0,0,1],[[first,.9,.47],[[151,129],.85,.42],[web2,.71,.35]],true)
]
export const footVeinRoutes=footVeinPaths.map(path=>path.points)

// Precompute cubic coefficients in the segment's local chord frame. The
// fragment shader only evaluates the curves near the sampled patch. This
// leaves the existing texture unit budget intact in both live and UV passes.
export function veinSpan(route,i){
  const [[x,y],r,a]=route[i],[[u,v],s,b]=route[i+1]
  const dx=u-x,dy=v-y,len=Math.hypot(dx,dy)
  function slope(k){
    const [[x0,y0]]=route[Math.max(0,k-1)],[[x1,y1]]=route[Math.min(route.length-1,k+1)]
    const tx=x1-x0,ty=y1-y0
    return Math.max(-1.45,Math.min(1.45,(dx*ty-dy*tx)/Math.max(1,dx*tx+dy*ty)))
  }
  // Derivatives share the same arc-length parameter on either side of
  // a knot. A turning point has zero derivative to avoid overshoot.
  function derivative(k,attr,tangent){
    if(k===0||k===route.length-1)return 0
    const before=route[k-1],at=route[k],after=route[k+1]
    const gradient=(p,q)=>(q[attr]-p[attr])/Math.hypot(q[0][0]-p[0][0],q[0][1]-p[0][1])
    const a=gradient(before,at),b=gradient(at,after)
    if(a*b<=0)return 0
    const bound=3*Math.min(Math.abs(a),Math.abs(b))/Math.hypot(1,1.45)
    const rate=Math.sign(a)*Math.min(bound,Math.abs(2*a*b/(a+b)))
    return rate*len*Math.hypot(1,tangent)
  }
  const start=slope(i),end=slope(i+1)
  return [[x,y,dx/len,dy/len],[len,start,end],[r,s,a,b],
    [derivative(i,1,start),derivative(i+1,1,end),derivative(i,2,start),derivative(i+1,2,end)]]
}
function segment(route,i){
  const vec=values=>'vec'+values.length+'('+values.map(t=>t.toFixed(5)).join(',')+')'
  return '    footSpan(path,uv,pixel,w,'+veinSpan(route,i).map(vec).join(',')+');'
}
function emitPath({points,visibility,fine}){
  const gains=visibility.map(x=>x.toFixed(2)).join(',')
  const segments=points.slice(1).map((_,i)=>segment(points,i)).join('\n')
  const factor='dot(blend,vec4('+gains+'))'+(fine?'*style.y':'')
  return `  gain=${factor};
  if(gain>.001){
    vec2 path=vec2(0.);
${segments}
    // Combine distinct tributaries only after the contiguous tube has
    // been reconstructed. Absorption accumulates, relief blends smoothly.
    path*=gain;
    field+=vec2(path.x,path.y*path.y);
  }`
}

export const footVeinGLSL=`
void footSpan(inout vec2 field,vec2 uv,float pixel,float w,vec4 basis,vec3 curve,vec4 shape,vec4 rates){
  vec2 q=uv-basis.xy;
  float u=dot(q,basis.zw),v=dot(q,vec2(-basis.w,basis.z));
  if(abs(v)>curve.x*.39+23.||u< -23.||u>curve.x+23.)return;
  // Partition the tube at its common tangent planes. A sample exactly
  // at a shared knot receives half from either side, avoiding a raised
  // bead where two rounded segment caps would otherwise overlap.
  vec2 along=(vec2(u,curve.x-u)+vec2(v,-v)*curve.yz)*inversesqrt(1.+curve.yz*curve.yz);
  vec2 cover=smoothstep(vec2(-1.6),vec2(1.6),along);
  if(cover.x*cover.y==0.)return;
  float t=clamp(u/curve.x,0.,1.);
  float h=t*(1.-t)*mix(curve.y,-curve.z,t);
  float slope=(1.-2.*t)*mix(curve.y,-curve.z,t)-t*(1.-t)*(curve.y+curve.z);
  // Correct the chord projection toward the actual nearest point.
  t=clamp(t+((u-curve.x*t)+slope*(v-curve.x*h))/(curve.x*(1.+slope*slope)),0.,1.);
  h=t*(1.-t)*mix(curve.y,-curve.z,t);
  vec2 delta=vec2(u,v)-curve.x*vec2(t,h);
  float blend=t*t*(3.-2.*t);
  vec2 radiusDepth=mix(shape.xz,shape.yw,blend)
    +t*(1.-t)*mix(rates.xz,-rates.yw,t);
  float radius=radiusDepth.x*w;
  float superficial=radiusDepth.y;
  // A wider, weaker optical footprint survives after the surface crest
  // has disappeared. Unitless approximation to depth-dependent scattering.
  float coverDepth=1.-superficial;
  vec2 widths=vec2(1.25*radius+1.7+1.55*coverDepth,radius+.74+coverDepth);
  vec2 blurred=widths*widths+pixel*pixel;
  float dist2=dot(delta,delta);
  vec2 weight=widths*inversesqrt(blurred)*exp(-dist2/blurred);
  field+=weight*(cover.x*cover.y*superficial)*vec2(.77,.21+.79*superficial);
}
vec3 footVessels(vec3 q,vec3 controls,float side,float pixel,vec2 style){
  float pattern=3.*style.x;
  vec4 blend=1.-smoothstep(vec4(0.),vec4(1.),abs(vec4(0.,1.,2.,3.)-pattern));
  vec2 uv=vec2(q.x,q.z-.47*(q.y-40.));
  float distal=1.-smoothstep(116.,165.,uv.y);
  float proximal=smoothstep(-12.,79.,uv.y);
  uv-=controls.xy*vec2(.25+.75*distal,.2+.8*distal*proximal);
  // Warp the entire graph together. Low frequency changes the course and
  // successive, weaker bands perturb local curvature without breaking joins.
  vec2 phase=vec2(side*2.71,side*1.42)+pattern*vec2(1.51,-2.09);
  // Keep the direction of the long channels. Short waves would put
  // equally prominent bends at every junction and crimp the highlights.
  uv.x+=2.6*(blend.y-blend.z)*sin(.039*uv.y+.83*side)*distal;
  uv.y+=3.4*blend.w*cos(.05*uv.x+side)*proximal;
  uv+=vec2(2.6,2.1)*sin(uv.yx*vec2(.056,.051)+uv*.021+phase);
  uv+=vec2(.68,.53)*sin(uv*vec2(.09,.076)-uv.yx*.096-phase.yx);
  float w=controls.z*(1.+.095*sin(uv.x*.073-uv.y*.087+side));
  vec2 field=vec2(0.);
  float gain;
${footVeinPaths.map(emitPath).join('\n')}
  field.y=sqrt(field.y);\n  float depth=.83+.19*cos(.082*uv.x+.069*uv.y+side)+.10*sin(.153*uv.x-.047*uv.y);
  // Different sections of the circuit are superficial on the two feet.
  float buried=side>0.?footGauss((uv.x-158.)/16.)*footGauss((uv.y-110.)/22.):
                       footGauss((uv.x-115.)/14.)*footGauss((uv.y-93.)/22.);
  // Suppress the opposite margin and bury short spans of the network.
  // A deeper vessel loses relief much faster than it loses coloration.
  float across=smoothstep(119.,176.,uv.x);
  float dominant=mix(1.-across,across,blend.z);
  float flank=mix(1.,.53+.62*dominant,blend.y+blend.z);
  float burial=footGauss((uv.y-74.+11.*sin(.18*uv.x+pattern))/13.);
  depth*=mix(1.-.77*buried,flank*(1.-.48*burial),1.-blend.x);
  // Expose a short crest on the inner instep and let the lower part
  // disappear under the skin before the knuckles.
  float crest=footGauss((uv.y-60.-side*6.)/36.);
  depth=mix(depth,.78+.34*crest+.105*sin(.11*uv.x+.074*uv.y+side),blend.y);
  // A steeply pointed ankle stretches the proximal chart along the shin.
  // Sink the relief before that bend, leaving some diffuse color visible.
  depth=min(depth,1.18)*mix(.16,1.,smoothstep(-6.,31.,uv.y));
  return vec3(field*vec2(.25+.78*depth,depth*depth),depth);
}
`
