// node scripts/fit/compare.mjs reference.png render.png [regions.json]
// node scripts/fit/compare.mjs --batch study.json [--pairs]
// {"revision":"v1","views":[{"name":"front","reference":"ref.png","render":"a.png","cameraKeys":["A","A"]}]}
// {"regions":{"joint":[20,40,50,90]},"mask":"alpha","threshold":128,"rows":[60,83]}
// Use identically framed images. Rectangles are [x,y,width,height], rows are absolute.
// All deltas are render minus reference, gradients are last third minus first third.
import {createHash} from 'node:crypto'
import {existsSync} from 'node:fs'
import {mkdtemp,readFile,realpath,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {dirname,join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

// Also runs in a blank offline page, keeping the full decoded frames in Chrome.
export function comparePixels({images=globalThis.fitImages,options={}}){
  const [reference,render]=images,{width,height}=reference
  if(images.length!==2||images.some(im=>im.width!==width||im.height!==height||im.data.length!==4*width*height))
    throw Error('Expected two RGBA images with identical dimensions. Register the views before comparison.')
  if(!options||typeof options!=='object'||Array.isArray(options))throw Error('Expected comparison options object.')
  const {regions={full:[0,0,width,height]},mask,threshold=128,rows=[]}=options
  if(Object.keys(options).some(k=>!['regions','mask','threshold','rows'].includes(k))||
    ![undefined,'alpha','light','dark'].includes(mask)||!(Number.isInteger(threshold)&&threshold>0&&threshold<=255)||
    !Array.isArray(rows)||rows.some(y=>!Number.isInteger(y)||y<0||y>=height)||(!mask&&rows.length))
    throw Error('Use mask alpha, light or dark with threshold 1–255 for scan rows. Rows must be image y coordinates.')
  if(!regions||typeof regions!=='object'||Array.isArray(regions)||!Object.keys(regions).length)
    throw Error('Provide named regions as [x,y,width,height].')
  const luma=(d,i)=>(2126*d[i]+7152*d[i+1]+722*d[i+2])/10000 // sRGB code values, not linear light
  const foreground=(d,i)=>d[i+3]>0&&(!mask||(mask==='alpha'?d[i+3]>=threshold:
    mask==='light'?luma(d,i)>=threshold:luma(d,i)<threshold))
  const difference=(a,b)=>a===null||b===null?null:b-a
  const delta=(a,b)=>Object.fromEntries(Object.keys(a).map(k=>[k,difference(a[k],b[k])]))

  function region([name,rect]){
    if(!Array.isArray(rect)||rect.length!==4||!rect.every(Number.isInteger))
      throw Error('Expected integer [x,y,width,height] for '+name)
    const [x,y,w,h]=rect
    if(x<0||y<0||w<=0||h<=0||x+w>width||y+h>height)throw Error('Outside image or empty region: '+name)
    function profile(){
      const bins=new Uint32Array(256),rgb=[0,0,0]
      const bands=Array.from({length:4},()=>({n:0,Y:0,rg:0}))
      let n=0,sum=0
      function add(d,i,u,v){
        const Y=luma(d,i)
        n++;sum+=Y;bins[Math.round(Y)]++
        for(let j=0;j<3;j++)rgb[j]+=d[i+j]
        function band(j){
          const b=bands[j]
          b.n++;b.Y+=Y;b.rg+=d[i]-d[i+1]
        }
        if(u<Math.floor(w/3))band(0)
        if(u>=w-Math.floor(w/3))band(1)
        if(v<Math.floor(h/3))band(2)
        if(v>=h-Math.floor(h/3))band(3)
      }
      function stats(){
        if(!n)return null
        const change=({n:a,...first},{n:b,...last},k)=>a&&b?last[k]/b-first[k]/a:null
        let p98=0,below=0
        while((below+=bins[p98])<.98*n)p98++
        return {r:rgb[0]/n,g:rgb[1]/n,b:rgb[2]/n,luma:sum/n,p98,
          lumaX:change(bands[0],bands[1],'Y'),lumaY:change(bands[2],bands[3],'Y'),
          redGreenX:change(bands[0],bands[1],'rg'),redGreenY:change(bands[2],bands[3],'rg')}
      }
      return {add,stats}
    }
    function span(d,row){
      let left=null,right=null
      const gaps=[]
      for(let u=x;u<x+w;u++)if(foreground(d,(row*width+u)*4)){
        left??=u
        if(right!==null&&u>right+1)gaps.push(u-right-1)
        right=u
      }
      return {left,right,width:left===null?0:right-left+1,gaps}
    }
    function scan(row){
      const a=span(reference.data,row),b=span(render.data,row)
      return {row,reference:a,render:b,delta:{left:difference(a.left,b.left),right:difference(a.right,b.right),
        width:b.width-a.width,gaps:a.gaps.length===b.gaps.length?a.gaps.map((g,i)=>b.gaps[i]-g):null}}
    }
    const a=profile(),b=profile()
    let common=0,union=0
    for(let v=0;v<h;v++)for(let u=0;u<w;u++){
      const i=((v+y)*width+x+u)*4
      const r=foreground(reference.data,i),s=foreground(render.data,i)
      if(r||s)union++
      if(!r||!s)continue
      common++
      a.add(reference.data,i,u,v);b.add(render.data,i,u,v)
    }
    const ref=a.stats(),actual=b.stats()
    const report={common,reference:ref,render:actual,delta:common?delta(ref,actual):null}
    if(mask)Object.assign(report,{union,iou:union?common/union:null,rows:rows.filter(row=>row>=y&&row<y+h).map(scan)})
    return [name,report]
  }
  return {width,height,regions:Object.fromEntries(Object.entries(regions).map(region))}
}

const nonempty=s=>typeof s==='string'&&s.trim().length>0
export function validateStudy(study){
  if(!nonempty(study?.revision)||!Array.isArray(study.views)||!study.views.length)
    throw Error('Expected a revision string and a nonempty views array.')
  const names=new Set()
  for(const view of study.views){
    if(!nonempty(view?.name)||names.has(view.name)||!nonempty(view.reference)||!nonempty(view.render))
      throw Error('Each view needs a unique name, reference and render.')
    if(Object.keys(view).some(k=>!['name','reference','render','cameraKeys','options'].includes(k)))
      throw Error(view.name+' has unknown fields. Use name, reference, render, cameraKeys and options.')
    names.add(view.name)
    const {cameraKeys}=view
    if(cameraKeys!==undefined&&(!Array.isArray(cameraKeys)||cameraKeys.length!==2||
      !nonempty(cameraKeys[0])||cameraKeys[0]!==cameraKeys[1]))
      throw Error(view.name+' needs two matching nonempty cameraKeys or none for a registered photo.')
  }
}

export async function pairFolder(){
  const root=await realpath(tmpdir())
  for(let d=root;d!==dirname(d);d=dirname(d))
    if(existsSync(join(d,'.git')))throw Error('Choose a temporary directory outside Git for private pairs.')
  return mkdtemp(join(root,'humanoit-pairs-'))
}

// Decode once in an offline page. Keep both raw ImageData buffers in the page
// so specialized measurement scripts can reuse the same color conversion.
export async function decodePair(page,{reference,render,base='.'}){
  const sha256={}
  await page.evaluate(()=>{globalThis.fitImages=[]})
  for(const [role,file] of Object.entries({reference,render})){
    const bytes=await readFile(resolve(base,file))
    if(bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('Expected a PNG: '+file)
    sha256[role]=createHash('sha256').update(bytes).digest('hex')
    await page.evaluate(async encoded=>{
      const img=new Image()
      img.src='data:image/png;base64,'+encoded
      await img.decode()
      const canvas=new OffscreenCanvas(img.naturalWidth,img.naturalHeight),ctx=canvas.getContext('2d')
      ctx.drawImage(img,0,0)
      globalThis.fitImages.push(ctx.getImageData(0,0,canvas.width,canvas.height))
    },bytes.toString('base64'))
  }
  const size=await page.evaluate(()=>{
    const [a,b]=globalThis.fitImages
    if(a.width!==b.width||a.height!==b.height)throw Error('Expected identical PNG dimensions. Register the views before comparison.')
    return {width:a.width,height:a.height}
  })
  return {sha256,...size}
}

async function compareView(page,base,{name,reference,render,cameraKeys,options={}},pair){
  const {sha256}=await decodePair(page,{reference,render,base})
  const stats=await page.evaluate(comparePixels,{options})
  if(!name)return stats
  if(pair){
    const data=await page.evaluate(()=>{
      const [a,b]=globalThis.fitImages,canvas=document.createElement('canvas')
      canvas.width=a.width*2;canvas.height=a.height
      const ctx=canvas.getContext('2d')
      ctx.putImageData(a,0,0);ctx.putImageData(b,a.width,0)
      return canvas.toDataURL().split(',')[1]
    })
    if(!data)throw Error('Could not encode paired image.')
    await writeFile(pair,Buffer.from(data,'base64'),{mode:0o600,flag:'wx'})
  }
  return {name,reference,render,cameraKeys,options,sha256,...stats,pair}
}

const json=async file=>JSON.parse(await readFile(file,'utf8'))
async function compareFiles(args){
  const [reference,render,config]=args,batch=reference==='--batch'
  if(!reference||!render||args.length>3||(batch&&config&&config!=='--pairs'))
    throw Error('Usage: node scripts/fit/compare.mjs reference.png render.png [regions.json] | --batch study.json [--pairs]')
  const study=batch?await json(render):null
  if(batch)validateStudy(study)
  const {chromium}=await import('playwright-core')
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage({offline:true})
    if(!batch)return await compareView(page,'.',{reference,render,options:config?await json(config):{}})
    const folder=config?await pairFolder():null,views=[]
    try{
      for(const view of study.views){
        const pair=folder?join(folder,(views.length+1)+'.png'):undefined
        views.push(await compareView(page,dirname(render),view,pair))
      }
    }catch(error){
      if(folder)await rm(folder,{recursive:true,force:true})
      throw Error(study.views[views.length].name+': '+error.message,{cause:error})
    }
    return {revision:study.revision,views}
  }finally{await browser.close()}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(await compareFiles(process.argv.slice(2)),null,2))
