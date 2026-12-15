// Reference coordinates (mm) unroll the instep toward the front of the ankle.
// The arch is a collector between marginal veins. Tributaries approach between
// metatarsals. The proximal network reconnects instead of recursively forking.
// https://www.ncbi.nlm.nih.gov/sites/books/NBK542295/
const medial=[116,96],first=[138,118],second=[154,106],third=[172,105],lateral=[183,84]
const inner=[106,64],outer=[168,50],fork=[136,82],high=[128,54]
const web1=[143,137],web2=[166,132],web3=[182,125],web4=[193,109]

// Each knot carries width and superficial visibility. Shared locations keep
// tributaries attached when the arch shifts or the character is mirrored.
export const footVeinRoutes=[
  // Anterior ankle, medial margin, dorsal arch and outer return.
  [[[102,-24],2.45,0],[[104,21],2.34,.64],[inner,2.18,.95],[medial,2.25,.79],
    [first,1.81,.74],[second,1.5,.31],[third,1.6,.58],[lateral,1.77,.8],
    [outer,2.14,.78],[[158,6],2.05,.31],[[154,-24],1.89,0]],
  // A loose proximal connection and a finer returning loop.
  [[inner,1.52,.78],[high,1.5,.61],[fork,1.67,.88],[second,1.41,.42]],
  [[fork,1.12,.55],[[148,72],1.04,.35],[outer,1.22,.42]],
  [[high,1.29,.46],[[124,33],1.08,.5],[[111,3],.86,0]],
  // Irregular metatarsal passages and their short digital tributaries.
  [[first,1.21,.6],[web1,1.13,.46],[[152,168],.76,0]],
  [[web1,.74,.34],[[135,158],.52,0]],
  [[second,1.09,.48],[web2,.95,.55],[[172,160],.67,0]],
  [[web2,.68,.35],[[158,154],.49,0]],
  [[third,.98,.44],[web3,.87,.36],[[190,145],.53,0]],
  [[lateral,1.19,.61],[web4,1.06,.42],[[198,133],.67,0]],
  [[web4,.75,.32],[web3,.81,.3]],
  [[web3,.62,.23],[[176,147],.49,0]],
  [[inner,1.17,.56],[[124,79],.96,.41],[fork,1.18,.38]],
  [[outer,1.33,.44],[[159,36],1.14,.53],[[149,18],.86,.38],[[137,-12],.61,0]],
  [[medial,1.56,.63],[[111,123],1.34,.46],[[122,161],.83,0]]
]

// Precompute cubic coefficients in the segment's local chord frame. The
// fragment shader only evaluates the curves near the sampled patch. This
// leaves the existing texture unit budget intact in both live and UV passes.
function segment(route,i){
  const [[x,y],r,a]=route[i],[[u,v],s,b]=route[i+1]
  const dx=u-x,dy=v-y,len=Math.hypot(dx,dy)
  function slope(k){
    const [[x0,y0]]=route[Math.max(0,k-1)],[[x1,y1]]=route[Math.min(route.length-1,k+1)]
    const tx=x1-x0,ty=y1-y0
    return Math.max(-1.45,Math.min(1.45,(dx*ty-dy*tx)/Math.max(1,dx*tx+dy*ty)))
  }
  const vec=values=>'vec'+values.length+'('+values.map(t=>t.toFixed(5)).join(',')+')'
  return '  footSpan(field,uv,pixel,w,'+vec([x,y,dx/len,dy/len])+','+vec([len,slope(i),slope(i+1)])+','+vec([r,s,a,b])+');'
}
export const footVeinGLSL=`
void footSpan(inout vec2 field,vec2 uv,float pixel,float w,vec4 basis,vec3 curve,vec4 shape){
  vec2 q=uv-basis.xy;
  float u=dot(q,basis.zw),v=dot(q,vec2(-basis.w,basis.z));
  if(abs(v)>curve.x*.39+14.||u< -14.||u>curve.x+14.)return;
  float t=clamp(u/curve.x,0.,1.);
  float h=t*(1.-t)*mix(curve.y,-curve.z,t);
  float slope=(1.-2.*t)*mix(curve.y,-curve.z,t)-t*(1.-t)*(curve.y+curve.z);
  // Correct the chord projection toward the actual nearest point.
  t=clamp(t+((u-curve.x*t)+slope*(v-curve.x*h))/(curve.x*(1.+slope*slope)),0.,1.);
  h=t*(1.-t)*mix(curve.y,-curve.z,t);
  vec2 delta=vec2(u,v)-curve.x*vec2(t,h);
  float radius=mix(shape.x,shape.y,t)*w;
  float visibility=mix(shape.z,shape.w,t*t*(3.-2.*t));
  // Light returning through the dermis is broader than the surface bulge.
  vec2 widths=vec2(radius*1.23+1.18-visibility*.63,radius+.55);
  vec2 blurred=widths*widths+pixel*pixel;
  vec2 weight=widths*inversesqrt(blurred)*exp(-dot(delta,delta)/blurred);
  vec2 sampleField=weight*visibility*vec2(.91,.34+.62*visibility);
  // Bounded smooth union. No doubled ridge or hard crease at a junction.
  field=max(field,sampleField)+.08*min(field,sampleField);
}
vec2 footVessels(vec3 q,vec3 controls,float side,float pixel){
  vec2 uv=vec2(q.x,q.z-.47*(q.y-40.));
  float distal=1.-smoothstep(116.,165.,uv.y);
  float proximal=smoothstep(-12.,79.,uv.y);
  uv-=controls.xy*vec2(.25+.75*distal,.2+.8*distal*proximal);
  // Warp the entire graph together. Low frequency changes the course and
  // successive, weaker bands perturb local curvature without breaking joins.
  vec2 phase=vec2(side*2.71,side*1.42);
  uv+=vec2(3.8,5.4)*sin(uv.yx*vec2(.069,.082)+uv*.032+phase);
  uv+=vec2(1.42,1.09)*sin(uv*vec2(.11,.078)-uv.yx*.147-phase.yx);
  uv+=.55*sin(uv.yx*.31+uv*.16+phase);
  uv+=.19*sin(uv.yx*.53-uv*.38-phase);
  float w=controls.z*(1.+.095*sin(uv.x*.187-uv.y*.143+side));
  vec2 field=vec2(0.);
${footVeinRoutes.flatMap(r=>r.slice(1).map((_,i)=>segment(r,i))).join('\n')}
  float depth=.74+.32*cos(.089*uv.x+.152*uv.y+side)+.18*sin(.249*uv.x-.055*uv.y);
  // Different sections of the circuit are superficial on the two feet.
  float buried=side>0.?footGauss((uv.x-158.)/16.)*footGauss((uv.y-110.)/22.):
                       footGauss((uv.x-115.)/14.)*footGauss((uv.y-93.)/22.);
  depth*=1.-.77*buried;
  return field*vec2(.25+.78*depth,depth*depth);
}
`
