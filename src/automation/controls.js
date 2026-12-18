import {Vector2} from 'three'
import {photo} from '../app/photo.js'
import {pickFaceVertex} from '../app/face-brush.js'
import {applyFaceRelax,createFaceRelax} from '../app/face-relax.js'
import {measurementReport} from '../app/measurement-report.js'
import {controlCatalog,listControls,setControls} from './controls-catalog.js'
import {CommandError} from './errors.js'

// A brush point uses the very same projection and framing as its PNG.
// Run the callback synchronously so no intermediate view is exposed.
function captureViews(ctx,{width,height,angle,focus,side},visit){
  const {stage,view}=ctx,{camera,renderer}=stage
  if(ctx.dom?.references?.active)throw new CommandError('Exit the reference board before capturing the character.')
  const saved=view.save(),spin=view.spin,aspect=camera.aspect
  const before=renderer.getSize(new Vector2()),ratio=renderer.getPixelRatio()
  try{
    const angles=angle==='triptych'?['front','threeQuarter','left']:[angle]
    const tile=Math.floor(width/angles.length)
    renderer.setDrawingBufferSize(tile,height,1)
    camera.aspect=tile/height
    camera.updateProjectionMatrix()
    for(const [i,direction] of angles.entries()){
      view.focus(focus,direction==='45'?'front':direction,false,side)
      if(direction==='45'){
        camera.position.sub(stage.orbit.target).applyAxisAngle(camera.up,Math.PI/4).add(stage.orbit.target)
        stage.orbit.update()
      }
      camera.updateMatrixWorld()
      visit(i,angles.length)
    }
  }finally{
    renderer.setDrawingBufferSize(before.x,before.y,ratio)
    camera.aspect=aspect
    camera.updateProjectionMatrix()
    view.restore(saved)
    if(spin)view.turntable()
  }
}

function capture(ctx,args){
  const {width,height}=args
  let canvas
  captureViews(ctx,args,(i,n)=>{
    const frame=photo(ctx)
    if(n===1)canvas=frame
    else{
      if(!canvas){
        canvas=document.createElement('canvas')
        canvas.width=width
        canvas.height=height
      }
      const x=Math.round(i*width/n)
      const end=Math.round((i+1)*width/n)
      canvas.getContext('2d').drawImage(frame,x,0,end-x,height)
    }
  })
  const data=canvas.toDataURL('image/png').split(',')[1]
  if(!data)throw new CommandError('PNG capture failed. Try a smaller size.')
  return {...args,image:{mimeType:'image/png',data}}
}

function checkFace(ctx){
  if(ctx.s.engine!=='epic'||!ctx.body?.head||!ctx.model?.head)throw new CommandError('Choose a character with a fitted face.')
  if(ctx.s.rig)throw new CommandError('Remove the animation rig before smoothing the face.')
  if(ctx.motion?.active)throw new CommandError('Stop motion playback before smoothing the face.')
  if(ctx.dom?.references?.active||ctx.fullImage)throw new CommandError('Return to the character view before smoothing the face.')
}

async function smoothFace(ctx,args,guard){
  const {point,expectedVertex,radiusMm:radius,strength,mirror,mode,passes,preview}=args
  let {vertex}=args
  checkFace(ctx)
  if(point){
    await ctx.body.head.enablePicking()
    guard()
    checkFace(ctx)
    captureViews(ctx,point,()=>{
      vertex=pickFaceVertex(ctx,{x:point.x*2-1,y:1-point.y*2})
    })
    if(vertex==null)throw new CommandError('Choose a visible point on exposed skin in a head, mouth or eyes capture.')
    if(expectedVertex!==undefined&&vertex!==expectedVertex)
      throw new CommandError('The point no longer picks the expected vertex. Capture and preview the face again.')
  }
  const stroke=createFaceRelax(ctx,{radius,strength,mirror,mode:mode==='restore'?'Restore':'Smooth'})
  if(!stroke.canDab(vertex))throw new CommandError('Choose an editable face vertex away from protected areas.')
  const result=stroke.dab(vertex,passes)
  const report={vertex,count:result?.count??0,peakMm:result?.peakMm??0,applied:false}
  if(preview||!result)return report

  guard()
  const state=ctx.s,before=state.head.localSmoothing
  ctx.edit(s=>applyFaceRelax(s,result),'commit',{panel:true})
  if(ctx.s!==state||state.head.localSmoothing===before)
    throw new CommandError('The editor rejected this brush edit. Check the face and active constraints.')
  return {...report,applied:true}
}

export function run(ctx,name,args,{signal,progress,guard=()=>signal.throwIfAborted()}){
  signal.throwIfAborted()
  switch(name){
    case 'humanoit_list_controls':return listControls(controlCatalog(ctx),args)
    case 'humanoit_set_controls':
      progress('Updating character…')
      return setControls(ctx,controlCatalog(ctx),args.changes)
    case 'humanoit_measurements':return measurementReport(ctx)
    case 'humanoit_smooth_face':
      progress(args.preview?'Previewing face brush…':'Applying face brush…')
      return smoothFace(ctx,args,guard)
    case 'humanoit_capture':
      progress('Rendering viewport…')
      return capture(ctx,args)
    default:throw new CommandError('Unknown control operation.')
  }
}
