import {jacketBuilder} from './jacket-builder.js'
import {bodyColliders} from './cloth-contact.js'
import {sandTop} from './sand-top.js'
import {sandShorts} from './sand-shorts.js'

export const stretchCuts={sandTop:[sandTop],sandShorts:[sandShorts]}

export function cutPanels(body,ref,item,parts=stretchCuts[item.type]){
  const builder=jacketBuilder(ref)
  for(const part of parts)part(builder,body,ref,item)
  const cut=builder.finish()
  if(builder.occlusion){
    cut.occlusion=new Float32Array(cut.regions.length)
    builder.occlusion.forEach((v,i)=>cut.occlusion[i]=v)
  }
  return cut
}

export function project(tree,p,contacts){
  for(let i=0;i<p.length;i+=3){
    const near=tree.closest(p[i],p[i+1],p[i+2],.032,null)
    // Loose folds outside the collision radius still have to move when
    // height changes. Keep their binding without pushing them into contact.
    if(!near&&(!contacts||!tree.closest(p[i],p[i+1],p[i+2],Infinity,null)))continue
    if(contacts){
      contacts[i]=tree.face;contacts[i+1]=tree.u;contacts[i+2]=tree.v
    }
    if(!near)continue
    const gap=tree.dx*tree.nx+tree.dy*tree.ny+tree.dz*tree.nz
    if(gap>=.002)continue
    const d=.002-gap
    p[i]+=tree.nx*d;p[i+1]+=tree.ny*d;p[i+2]+=tree.nz*d
  }
}

// A change of relief leaves the panel topology, seams and materials
// intact. Return only attributes that depend on the new fitting surface.
export function refitStretch(body,ref,item){
  const {positions,uv,occlusion}=cutPanels(body,ref,item)
  const base=positions.slice(),contacts=new Float32Array(base.length)
  project(bodyColliders(body,ref)[0].tree,base,contacts)
  return {positions,uv,occlusion,base,contacts}
}
