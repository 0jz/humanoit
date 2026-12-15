// Cross-sections in the same welded material chart as foot-detail.
// Each station describes longitudinal position, distance from the midline,
// dorsal height, transverse radius and elevation, all in millimetres.
// The distal shoulders follow the individual rays over the toe roots.
const paths=[
  [[36,124,107,10,0],[60,122,79,8,.68],[91,125,58,6.8,1.61],[131,129,42,6.1,2.10],[155,131,32,7.4,1.68],[171,135,27,6,.95],[185,137,24,6,0]],
  [[43,140,92,9,0],[75,145,68,6,.38],[102,149,53,5.5,1.50],[135,154,36,5.3,2.03],[149,156,31,5.4,1.45],[162,160,26,5.1,.82],[176,163,23,4.6,0]],
  [[54,149,77,8,0],[87,158,56,6.2,.64],[111,165,44,6.2,1.16],[135,172,33,5.5,1.29],[150,176,26,5.6,.92],[166,179,21,4.8,0]],
  [[57,155,72,8,0],[83,167,51,7,.58],[105,178,37,6,.95],[127,186,28,6.4,.89],[142,191,22,5.4,.71],[156,195,19,4.7,0]],
  [[44,153,78,9,0],[68,166,51,7,.51],[85,176,39,6.4,1.12],[102,184,33,6.8,1.26],
   [110,194,26,6.8,.92],[122,200,21,5.8,.64],[137,204,18,5.2,.52],[151,205,15,5,0]]
]
// Broader than the digital tendons, crossing the lateral midfoot before
// joining the fifth ray. This affects the mesh, never the vessel field.
const border=[[11,165,54,12,0],[30,170,49,9,.89],[54,173,46,9,1.77],[68,179,36,9.8,2.17],
  [85,189,29,8.8,2.03],[102,199,23,8.6,1.68],[118,202,21,8.1,1.29],
  [131,204,19,6.7,.86],[146,200,17,5.2,.51],[153,199,16,5,0]]

const bell=x=>Math.exp(-x*x)
function profile(path,x,y,z,spread){
  if(z<=path[0][0]||z>=path[path.length-1][0])return 0
  let i=1
  while(path[i][0]<z)i++
  const a=path[i-1],b=path[i],lo=path[i-2]??a,hi=path[i+1]??b
  const span=b[0]-a[0],t=(z-a[0])/span,h=t*t*(3-2*t)
  // Continuous tangents keep grazing light smooth across stations.
  function at(j){
    const u=lo===a?0:(b[j]-lo[j])*span/(b[0]-lo[0])
    const v=hi===b?0:(hi[j]-a[j])*span/(hi[0]-a[0])
    return a[j]+h*(b[j]-a[j])+t*(1-t)*((1-t)*u-t*v)
  }
  const height=at(2)
  const lateral=(x-at(1))/(at(3)*spread)
  const vertical=(y-height)/Math.min(16,.37*height)
  return at(4)*bell(lateral)*bell(vertical)
}

// A shallow channel between the lateral ankle and the raised front of
// the joint. Follow the sloping surface into the shin in rest space.
// Each lobe has a rest centre, radii, lateral/vertical slope along
// the foot, and height in mm. Skin triangles here span several mm.
// Share displacement between the physical mesh and a continuous normal
// detail so the crest survives interpolation without doubling its height.
const ankleLobes=[
  [[159,83,30],[14,7.1,39],[.30,.42],3.9],
  [[163,76,18],[12,6.9,13],[0,.26],-3.24],
  [[165,61,11],[13,11,18],[0,.1],2.7]
]
const meshFraction=.49
const percent=v=>Number.isFinite(v)?Math.min(100,Math.max(0,v)):0
export function ankleGain(d){
  return .01*percent(d?.ankleRidge)*(1-.0052*percent(d?.cushion))
}
function ankleProfile(x,y,z){
  let sum=0
  for(const [[a,b,c],[rx,ry,rz],[sx,sy],h] of ankleLobes){
    const dz=z-c,u=(x-a+sx*dz)/rx,v=(y-b+sy*dz)/ry,w=dz/rz
    sum+=h*Math.exp(-u*u-v*v-w*w)
  }
  return sum*meshFraction
}

const vector=values=>'vec'+values.length+'('+values.map(v=>v.toFixed(4)).join(',')+')'
// The Studio shader converts one height unit to 0.105 mm.
export const ankleNormalGLSL=`
uniform vec2 ankleGain;
float ankleLobe(vec3 p,vec3 center,vec3 radius,vec2 slope){
  vec3 q=p-center;
  q.xy+=slope*q.z;
  q/=radius;
  return exp(-dot(q,q));
}
float ankleHeight(vec3 p){
  float h=0.;
  ${ankleLobes.map(([center,radius,slope,h])=>
    'h+='+h.toFixed(4)+'*ankleLobe(p,'+vector(center)+','+vector(radius)+','+vector(slope)+');').join('\n  ')}
  return h*${((1-meshFraction)/.105).toFixed(6)};
}
`

export function dorsalContours(x,y,z,d,routes,tendons){
  const cover=d.cushion*.01,spread=1+.5*cover
  let tips=0,medial=0
  if(d.medialWarmth)medial=profile(paths[0],x-3,y,z,1.65)
  if(d.toeExtensors&&d.tendon){
    for(let k=0;k<paths.length;k++){
      const rise=profile(paths[k],x,y,z,spread)
      if(rise<.001)continue
      tips+=rise
      if(d.tendonFlex)routes.push({tendon:tendons[k],weight:rise*d.toeExtensors*.01})
    }
  }
  const edge=profile(border,x,y,z,spread)
  const hollow=bell((x-157)/11)*bell((z-45)/15)*bell((y-82)/20)
  const shoulder=bell((x-168)/9)*bell((z-30)/25)*bell((y-60)/19)
  // Color extends around the first tendon and fifth metatarsal head,
  // instead of tracing a narrow stripe on the crest.
  const flush=bell((x-204)/14)*bell((z-110)/17)*bell((y-21)/11)
  const warmth=.01*(.43*medial*d.medialWarmth+.78*flush*d.outerFlush)
  const ankle=d.ankleRidge?ankleGain(d)*ankleProfile(x,y,z):0
  const outer=edge*.01*d.outerSweep*(1-.52*cover)
  const relief=ankle+outer-.01*(2.3*hollow-1.64*shoulder)*d.ankleHollow*(1-.52*cover)
  return {relief,outer,warmth,tendon:tips*(1-.62*cover)}
}
