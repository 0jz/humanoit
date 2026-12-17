// Three rigid attachment points on each jaw supply its moving coordinate
// system. Find them on the shared face binding, independent of crown shapes.
// The native mouth topology is otherwise needed only for tongue and throat.
import {Matrix4,Vector3} from 'three'
import {HEAD,TEETH} from './archive.js'

function basis(points,ids){
  const [a,b,c]=ids.map(i=>new Vector3().fromArray(points,3*i))
  const x=b.clone().sub(a),mid=a.lerp(b,.5),forward=c.clone().sub(mid)
  const width=x.length(),depth=forward.length()
  x.normalize()
  const y=forward.cross(x).normalize(),z=x.clone().cross(y)
  return {matrix:new Matrix4().makeBasis(x,y,z).setPosition(c),width,depth}
}
export function dentalFrames(db,base){
  return ['Upper','Lower'].map((name,index)=>{
    const bone=db.jointNames.indexOf('FACIAL_C_Teeth'+name)
    const y=index?1.526:1.55
    const ids=[[-.024,.079],[.024,.079],[0,.114]].map(([x,z])=>{
      let best=Infinity,id=-1
      for(let i=0;i<TEETH;i++){
        const j=db.skinOffsets[HEAD+i]
        if(db.skinIds[j]!==bone||db.skinWeights[j]<.9999)continue
        const distance=(base[3*i]-x)**2+(base[3*i+1]-y)**2+(base[3*i+2]-z)**2
        if(distance<best){best=distance;id=i}
      }
      if(id<0)throw Error('Missing rigid jaw attachment · '+name)
      return id
    })
    const {matrix,width,depth}=basis(base,ids)
    return {ids,inverse:matrix.invert().elements,width,depth}
  })
}
export function jawMatrix(frame,points){
  const {matrix,width,depth}=basis(points,frame.ids)
  const x=width/frame.width,z=depth/frame.depth
  return matrix.scale(new Vector3(x,(x+z)*.5,z)).multiply(new Matrix4().fromArray(frame.inverse))
}
