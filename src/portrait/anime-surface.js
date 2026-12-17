import {BufferAttribute,BufferGeometry,DynamicDrawUsage,Group,Mesh} from 'three'
import {clamp,smooth} from '../math/mesh.js'

// Sculpt in units of head height, from chin to crown. Transverse sections
// are [height, half width, brow/cheek plane, occiput]. Use polar latitude
// for interpolation so the ends close with horizontal tangent planes.
const latitude=y=>Math.acos(clamp(1-2*y,-1,1))
const profiles=[
  [0,0,.294,.294],[.012,.048,.329,.184],[.048,.114,.343,.035],
  [.105,.197,.368,-.095],[.16,.249,.387,-.17],[.225,.287,.383,-.25],
  [.3,.315,.365,-.32],[.41,.343,.35,-.38],[.5,.361,.405,-.412],
  [.59,.368,.426,-.418],[.7,.36,.409,-.407],[.8,.33,.367,-.36],
  [.9,.259,.28,-.279],[.97,.152,.157,-.16],[1,0,0,0]
].map(([y,w,f,b])=>[latitude(y),w,(f+b)/2,(f-b)/2])
function section(y){
  const t=latitude(y)
  let i=0
  while(i<profiles.length-2&&t>profiles[i+1][0])i++
  const a=profiles[i-1],b=profiles[i],c=profiles[i+1],d=profiles[i+2]
  const span=c[0]-b[0],u=(t-b[0])/span,v=1-u
  function interpolate(k){
    const m=a?span*(c[k]-a[k])/(c[0]-a[0]):k===2?0:c[k]-b[k]
    const n=d?span*(d[k]-b[k])/(d[0]-b[0]):k===2?0:c[k]-b[k]
    return b[k]*v*v*(1+2*u)+c[k]*u*u*(1+2*v)+u*v*(v*m-u*n)
  }
  return {width:interpolate(1),center:interpolate(2),radius:interpolate(3)}
}
const bell=x=>Math.exp(-x*x)
const jawWeight=y=>1-smooth(.09,.24,y)

// The overlays use the same analytic surface as the mesh, including the
// moving jaw and lip volume. Relief fades out before the side seam.
function front(x,y,c,ring,smile,pucker){
  const base=ring.center+c*ring.radius
  if(y>.76||y<.015||c<=0)return base
  const u=Math.abs(x)
  const orbit=-.028*bell((u-.21)/.156)*bell((y-.46)/.114)
  const temple=-.029*bell((u-.296)/.11)*bell((y-.549)/.101)
  const bridge=.052*bell((y-.368)/.109)*bell(x/.074)
  const tip=.064*bell((y-.279)/.045)*bell(x/.05)
  const philtrum=.016*bell((y-.208)/.041)*bell(x/.095)
  const lipY=y-.157-.008*smile*smooth(0,.059,u)
  const lip=(.015+.018*pucker)*bell(lipY/.028)*bell(x/.071)
  const cheek=(.012+.009*smile)*bell((u-.177)/.109)*bell((y-.275)/.08)
  return base+(orbit+temple+bridge+tip+philtrum+lip+cheek)*smooth(0,.55,c)*smooth(.015,.074,y)*smooth(.76,.645,y)
}

// One vertex at each pole, shared vertices along every parallel. No
// duplicated meridian, so vertex normals stay continuous on the profile.
function loft(segments,steps){
  const geometry=new BufferGeometry(),indices=[]
  const count=segments*(steps-1)+2
  geometry.setAttribute('position',new BufferAttribute(new Float32Array(3*count),3))
  for(let i=0;i<segments;i++){
    const j=(i+1)%segments
    indices.push(0,1+j,1+i)
    let r=1
    for(;r+segments<count-1;r+=segments){
      indices.push(r+i,r+j,r+i+segments,r+j,r+j+segments,r+i+segments)
    }
    indices.push(r+i,r+j,count-1)
  }
  geometry.setIndex(indices)
  return geometry
}

function earGeometry(){
  const columns=56,rows=44,geometry=loft(columns,rows)
  const p=geometry.attributes.position
  for(let j=0,index=0;j<=rows;j++){
    const v=-Math.cos(Math.PI*j/rows),r=Math.sin(Math.PI*j/rows)
    for(let i=0;i<(j===0||j===rows?1:columns);i++){
      const t=-i*Math.PI*2/columns,u=r*Math.sin(t),side=r*Math.cos(t)
      // Helix, inner fold and a shallow central bowl. The lobe leans
      // inward and forward to blend into the ascending jaw.
      const d=Math.sqrt(u*u+v*v)
      const rim=.02*bell((d-.81)/.136)
      const fold=.012*bell((d-.49)/.132)*smooth(-.55,.43,v-u)
      const bowl=.027*bell((u-.12)/.49)*bell((v+.03)/.59)
      const out=.054*side+(rim+fold-bowl)*smooth(0,.45,side)
      const along=u*.078*(1+.23*v)
      p.setXYZ(index++,.329+.89*out-.46*along+.036*v,.346+.119*v,-.075+.46*out+.89*along-.037*v)
    }
  }
  geometry.computeVertexNormals()
  return geometry
}

export function createAnimeSurface(material){
  const group=new Group(),segments=144,rows=144
  group.name='Anime head'
  const geometry=loft(segments,rows),head=new Mesh(geometry,material)
  geometry.attributes.position.setUsage(DynamicDrawUsage)
  head.name='Anime face'
  group.add(head)
  const ears=earGeometry()
  for(const sign of [-1,1]){
    const ear=new Mesh(ears,material)
    ear.name=sign>0?'Left ear':'Right ear'
    ear.scale.x=sign;group.add(ear)
  }

  const rings=Array.from({length:rows+1},(_,j)=>{
    const y=.5-.5*Math.cos(Math.PI*j/rows)
    return {y,...section(y)}
  })
  let jaw,smile,pucker
  function neutralDepth(x,y){
    const ring=section(y),s=ring.width?x/ring.width:0
    return front(x,y,Math.sqrt(Math.max(0,1-s*s)),ring,smile,pucker)
  }
  function depth(x,y){
    // Invert the strictly increasing jaw deformation at the queried y.
    let h=y
    if(jaw&&y<.24){
      let lo=Math.max(0,y),hi=Math.min(.24,y+.09*jaw)
      for(let i=0;i<16;i++){
        h=(lo+hi)*.5
        // The inner mouth is entirely in front of the hinge.
        const hinge=Math.abs(x)<.1&&y>.045?1:smooth(-.13,.255,neutralDepth(x,h))
        if(h-.09*jaw*jawWeight(h)*hinge<y)lo=h
        else hi=h
      }
    }
    return neutralDepth(x,h)
  }
  function update(channels={}){
    const j=clamp(channels.jawOpen??0,0,1),s=clamp(channels.smile??0,0,1),p=clamp(channels.pucker??0,0,1)
    if(j===jaw&&s===smile&&p===pucker)return
    const first=jaw==null,onlyJaw=s===smile&&p===pucker
    jaw=j;smile=s;pucker=p
    const positions=geometry.attributes.position
    let index=0
    for(let r=0;r<=rows;r++){
      const ring=rings[r],{y,width}=ring
      if(!first&&y>(onlyJaw ? .24 : .58))break
      const opening=.09*jaw*jawWeight(y)
      for(let i=0;i<(r===0||r===rows?1:segments);i++){
        const angle=i*2*Math.PI/segments,x=width*Math.sin(angle)
        const z=onlyJaw?positions.getZ(index):front(x,y,Math.cos(angle),ring,smile,pucker)
        // Fade out toward the hinge under the ear; keep the rear skull fixed.
        const height=y-opening*smooth(-.13,.255,z)
        positions.setXYZ(index++,x,height,z)
      }
    }
    positions.needsUpdate=true
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
  }
  update()
  return {group,depth,update,dispose(){group.removeFromParent();geometry.dispose();ears.dispose()}}
}
