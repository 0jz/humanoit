// Original procedural crown and gingiva study. Lengths in mm. Front is +Z.
import * as T from 'three'
const {sin,cos,abs,pow,exp,sqrt,PI}=Math
const clamp=x=>Math.min(1,Math.max(0,x))
const mix=(a,b,t)=>a+(b-a)*t
const ease=t=>clamp(t)**2*(3-2*clamp(t))
const smooth=(a,b,t)=>ease((t-a)/(b-a))
const bell=x=>exp(-x*x)
const spow=(x,n)=>Math.sign(x)*pow(abs(x),n)
const lerpColor=(a,b,k)=>a.map((v,i)=>mix(v,b[i],clamp(k)))
const rgb=c=>new T.Color(c).toArray()
// contact width, exposed height, buccolingual depth, biting plane offset
const maxilla=[[8.55,10.55,6.65,0],[6.68,9.1,6.15,.94],[7.6,10.1,7.65,.2],[7.05,8.35,9.15,.54],[6.85,7.95,9.35,.58],[10.3,7.55,10.75,.62],[9.86,7.2,10.5,.43]]
const mandible=[[5.41,8.55,5.65,0],[5.95,8.85,6.05,.08],[6.87,9.58,7.0,-.12],[6.96,8.02,7.82,.27],[7.13,7.62,8.45,.35],[10.8,7.47,9.82,.39],[10.32,7.12,9.78,.36]]
function curve(points,t){
  let i=1
  while(i<points.length-1&&t>points[i][0])i++
  const [a,va]=points[i-1],[b,vb]=points[i]
  const l=points[Math.max(0,i-2)],r=points[Math.min(points.length-1,i+1)]
  const f=clamp((t-a)/(b-a)),g=1-f
  return mix(va,vb,ease(f))+g*f*(b-a)*(g*(vb-l[1])/(b-l[0])-f*(r[1]-va)/(r[0]-a))
}
function layout(upper,opt){
  const line=upper?maxilla:mandible
  const angles=upper?[[0,0],[9,.41],[17,.86],[23,1.13],[32,1.34],[45,1.47],[70,1.58]]:
    [[0,0],[7,.4],[13,.77],[19,1.08],[27,1.31],[43,1.46],[68,1.58]]
  const table=[]
  let x=0,z=upper?21:18.48
  for(let i=0;i<=1600;i++){
    const a=curve(angles,i/20)
    table.push([x,z,a])
    x+=cos(a)/20;z-=sin(a)/20
  }
  function point(s,y,d){
    const side=Math.sign(s),u=abs(s)*20,i=Math.floor(u),r=table[i],v=table[i+1]
    const a=mix(r[2],v[2],u-i)
    return [side*(mix(r[0],v[0],u-i)+d*sin(a)),y,mix(r[1],v[1],u-i)+d*cos(a)]
  }
  const row=[]
  for(const side of [-1,1]){
    let start=0
    line.forEach(([w,h,d,lift],i)=>{
      const dir=upper?1:-1
      const pitch=w+Math.max(0,opt.spacing)*(i<3?.72:.18)
      const center=side*(start+pitch/2)
      const seed=3.6*i+side*2.1+(upper?0:3)+opt.seed*2.39996
      const rand=opt.character
      const base=(upper?-.56:.46)+dir*(lift+(i>=3?.16+(i===6?.14:0)+.12*rand*sin(seed*2.2):.3*rand*sin(seed*2.2)))
      const length=opt.size*(i<3?1:.5)+(upper&&i===0?opt.front*1.35:0)+(i===2?opt.canine*.97:0)
      const edge=base-dir*length
      const neck=base+dir*h
      row.push({upper,dir,side,i,w,h:h+length,d,edge,neck,center,pitch,seed,
        tilt:rand*.32*sin(seed+.3),advance:rand*.37*cos(seed)+(i===0&&upper?.42*opt.front:0),
        twist:rand*.39*sin(seed*1.87),point})
      start+=pitch
    })
  }
  row.sort((a,b)=>a.center-b.center)
  return {row,point}
}
// Rings wind from the occlusal pole toward the embedded root. The end
// poles share vertices so the meshes also close when exported.
function lathe(N,M,flip,sample){
  const positions=[],colors=[],idx=[],rings=[]
  for(let j=0;j<=M;j++){
    const ring=[]
    const count=(j===0||j===M)?1:N
    for(let i=0;i<count;i++){
      const [p,c,ao]=sample(i*2*PI/N,j/M,j)
      ring.push(positions.length/3)
      positions.push(...p)
      colors.push(...c.map(k=>k*ao))
    }
    rings.push(ring)
    if(!j)continue
    const prev=rings[j-1]
    for(let i=0;i<N;i++){
      const a=prev[i%prev.length],b=ring[i%ring.length],c=prev[(i+1)%prev.length],d=ring[(i+1)%ring.length]
      if(a!==c)idx.push(...(flip?[a,c,b]:[a,b,c]))
      if(b!==d)idx.push(...(flip?[b,c,d]:[b,d,c]))
    }
  }
  return {positions,colors,idx}
}
function crown(t,opt){
  const {i,side,dir,w,d,h,edge,upper,point,center,advance,twist,tilt,seed}=t
  const back=i>=3,molar=i>=5,fang=i===2
  const body=lerpColor(rgb(0xead7b5),rgb(0xfffdf7),opt.white)
  const root=lerpColor(rgb(0xc79565),rgb(0xffe3ca),opt.white)
  const rim=lerpColor(rgb(0xdadcd8),rgb(0xffffff),opt.white)
  const N=24,M=20
  const cap=back?7:2
  return lathe(N,M,!upper,(a,v,j)=>{
    const rho=clamp(j/cap)
    const f=clamp((j-cap)/(M-cap))
    const q=1.25*f
    const end=sqrt(1-smooth(1.09,1.25,q))
    const round=opt.round
    const exponent=back?.69:mix(.51,.79,round)+.16*smooth(.55,1,q)
    const X=spow(cos(a),exponent),Z=spow(sin(a),exponent)
    const xx=X*rho,zz=Z*rho
    let width,depth,dy,dz,ao=1
    if(!back){
      const b=fang?.14:.09
      width=curve([[0,.89-round*.115],[b,.972],[.33,1],[.54,.966],[.8,.876],[1,.743],[1.25,.58]],q)
      if(fang)width*=1-.11*bell((q-.02)*5)
      depth=curve([[0,.145],[.08,.347],[.36,.646],[.72,.975],[.87,1],[1.25,.76]],q)
      dz=curve([[0,.61],[.18,.545],[.46,.36],[.8,.06],[1.25,-.05]],q)*d*.5
      const flank=xx*side
      const corner=(.27+round*.86+(i===1?.28:0)+.22*flank)*pow(abs(xx),4)
      const tip=fang?(1.64+opt.canine*.46)*pow(abs(xx+.09*side),1.35)+.19*flank:corner
      dy=(tip+.13*flank+.047*cos(9*xx+seed)*pow(1-q/1.25,3))*(1-smooth(0,.56,q))+.21*rho**4
      // A shallow lingual fossa and two transition lines on the labial surface.
      dz+=smooth(0,-.7,zz)*(.78*bell((q-.42)*4)*bell(xx*1.68)-.36*bell((q-.77)*8))
      dz+=smooth(.15,.85,zz)*((fang?.37:.15)*bell(xx*3.65)-.067*bell((abs(xx)-.39)*9)+.023*cos(xx*15+q*1.2))*(1-smooth(.7,1,q))
      dz-=.3*xx*xx*(1-smooth(.2,.96,q))
    }else{
      width=curve([[0,.82],[.14,.963],[.33,1],[.58,.946],[.85,.846],[1.25,.68]],q)
      depth=curve([[0,.78],[.19,.966],[.42,1],[.68,.951],[1,.824],[1.25,.67]],q)
      dz=-.24+.09*cos(zz*5)
      const x=xx*side,z=zz
      const ridge=(cx,cz,wx,wz)=>bell((x-cx)/wx)*bell((z-cz)/wz)
      const peaks=molar?ridge(-.44,.52,.39,.42)+.91*ridge(.48,.47,.41,.45)+.94*ridge(-.43,-.46,.43,.43)+.78*ridge(.46,-.46,.4,.46):
        1.16*ridge(-.06,.54,.59,.42)+.91*ridge(.03,-.49,.58,.44)
      const fissure=(.33*bell((z+.068*sin(6*x))/.093)*bell(x*1.5)+(molar?.24*bell((x-.05*sin(7*z))/.09)*bell(z*1.6):0))
      dy=(1.18-1.35*peaks+fissure+.22*rho**8)*(1-smooth(0,.48,q))
      dz-=.19*bell(xx*5)*smooth(.15,.9,zz)*(molar?1:-1)*bell(q*2.8)
      ao-=.44*fissure*(1-smooth(0,.12,q))
    }
    const u=xx*width*end*(1-.058*(1-zz)*.5)
    // Keep the two contact faces just inside their arc-length stations.
    const offset=w*(.519-.05*Math.min(0,opt.spacing))*u+tilt*(1-f)
    const threshold=w*.46
    const delta=Math.max(0,abs(offset)-threshold)
    const limit=w*.04-.009
    const s=center+Math.sign(offset)*(Math.min(abs(offset),threshold)+limit*Math.tanh(delta/limit))
    const y=edge+dir*(h*q+dy*end)
    const z=(dz+zz*d*.5*depth*end+advance*(1-f)+twist*u*(1-f))*end
    const micro=.009*sin(23*xx+q*1.3+seed)*smooth(.18,.72,zz)*end
    const pos=point(s,y,z+micro)
    const enamel=lerpColor(lerpColor(body,rim,(1-smooth(.03,.27,q))*(back?.18:.62)),root,smooth(.52,1.08,q)*.76)
    ao*=1-.38*smooth(.75,1,abs(u))-.32*smooth(.68,1.05,q)-.15*smooth(.5,1,-zz)
    ao*=1-.22*smooth(2,7,i)
    ao*=1-.047*bell((q-.18)*12)*(.5+.5*sin(xx*10))-.022*sin(xx*13+seed)*sin(4*q+xx)
    ao*=1-.055*smooth(.3,1,zz)*bell((q-.78)*15)
    return [pos,enamel,ao]
  })
}
function gingiva(layout,upper,opt){
  const {row,point}=layout,dir=upper?1:-1
  const edge=row.at(-1).center+row.at(-1).pitch/2
  const pale=lerpColor(rgb(0xbc6260),rgb(0xfba89b),opt.gum)
  const deep=lerpColor(rgb(0x762f30),rgb(0xbc565a),opt.gum)
  return lathe(20,224,!upper,(angle,v)=>{
    const s=(v*2-1)*(edge+3)
    const cs=cos(angle),sn=sin(angle)
    const own=row.find(r=>s<r.center+r.pitch/2)||row.at(-1)
    let neck=0,radius=0,sum=0
    for(const r of row){
      const weight=bell((s-r.center)/(r.pitch*.62))
      neck+=weight*r.neck;radius+=weight*r.d/2;sum+=weight
    }
    neck/=sum;radius/=sum
    const u=clamp(abs(s-own.center)*2/own.pitch)
    const crest=1-cos(u*PI*.5)**.93
    const taper=sqrt(1-clamp((abs(s)-edge+.9)/3.9)**2)
    const front=smooth(24,4,abs(s))
    const roll=spow(sn,.79),face=spow(cs,.74)
    const root=bell((roll+.15)*1.25)*(1-crest)
    const scallop=(2.2+front*.47)*crest*smooth(.32,-.94,roll)
    const y=neck+dir*(3.91+opt.recession+taper*(roll*4.86-scallop+.13*sin(s*.66)*smooth(-.25,.8,roll)))
    let z=(radius+.24+front*.14)*face+.42*root*face-.23*crest*face
    z-=.42*smooth(-.1,1,roll)
    z+=.13*bell((roll+.63)*9)*cs
    z+=.012*sin(s*2.7+roll*8)*cos(s*3.2-roll*6)
    const tint=lerpColor(pale,deep,.22+.62*smooth(-.77,1,roll)+.08*sin(s*.95+1.5*roll)+.06*sin(s*1.77-3*roll))
    const stipple=.015*sin(s*13+sin(roll*17))*sin(s*6.2+roll*54)
    const shade=(1+stipple-.17*crest-.24*smooth(-.47,-.95,roll))*(1-.2*smooth(24,50,abs(s)))
    return [point(s,y,z*taper),tint,shade]
  })
}
// Continuous variations also accept the numbered presets in older projects.
function style(teeth){
  const {variation=0,variant,roundness=0,irregularity=0,seed=0,wear=0}=teeth
  const sample=(n,k)=>n===0?0:sin(n*1.43+k*2.72)
  const step=variation*8,lo=Math.floor(step)
  const value=k=>variant!=null?variation*sample(variant,k):mix(sample(lo,k),sample(lo+1,k),step-lo)
  return {
    front:(teeth.frontPair??0)+value(1)*.25,spacing:teeth.spacing??0,
    round:clamp(.32+roundness*.45+value(2)*.2-wear*.19),seed,
    character:clamp(.32+irregularity*.68+value(3)*.21),
    canine:(teeth.canine??0)+value(4)*.25,
    size:(teeth.length??0)*1.28-wear*.96+value(5)*.55,
    recession:(teeth.recession??0)*1.6,white:.32,gum:.48
  }
}

// Batch both arches into one indexed draw. Ranges are stable across edits.
// Each arch is rigid during speech, so only its placement changes per frame.
export function buildDentition(teeth={}){
  const opt=style(teeth),positions=[],colors=[],indices=[],arches=[]
  for(const upper of [true,false]){
    const path=layout(upper,opt)
    const start=positions.length/3,sign=upper?1:-1
    const shift=(upper?teeth.upperShift:teeth.lowerShift)??0
    function append(part){
      const offset=positions.length/3
      for(const i of part.idx)indices.push(offset+i)
      for(let i=0;i<part.positions.length;i+=3){
        const [x,y,z]=[part.positions[i],part.positions[i+1],part.positions[i+2]]
        positions.push((x*(1-.09*(teeth.narrow??0))+shift*1.6)*.001,
          1.536+.001*(y-sign*.78*(teeth.overbite??0)),
          .092+.001*(z+sign*.97*(teeth.overjet??0)))
      }
      for(const c of part.colors)colors.push(c)
    }
    for(const tooth of path.row)append(crown(tooth,opt))
    const gums=positions.length/3
    append(gingiva(path,upper,opt))
    arches.push({start,gums,end:positions.length/3})
  }
  return {positions:new Float32Array(positions),colors:new Float32Array(colors),
    indices:new Uint16Array(indices),arches}
}
