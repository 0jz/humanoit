import {strToU8,zipSync,zlibSync} from 'fflate'
import {accents} from '../portrait/accents.js'
import {appearanceControls} from '../portrait/complexion.js'
import {lipMapWidth as width,lipMapHeight as height,unpackLipMap} from './map.js'

// Write raw linear texels without a canvas color transform, alpha
// premultiplication or a PNG profile. Only grayscale and RGB8 are needed.
const crcTable=Uint32Array.from({length:256},(_,i)=>{
  for(let j=0;j<8;j++)i=(i>>>1)^(i&1?0xedb88320:0)
  return i
})
function png(pixels,channels){
  const stride=width*channels,rows=new Uint8Array((stride+1)*height)
  for(let y=0;y<height;y++)rows.set(pixels.subarray(y*stride,(y+1)*stride),y*(stride+1)+1)
  const compressed=zlibSync(rows,{level:4})
  const out=new Uint8Array(8+3*12+13+compressed.length),view=new DataView(out.buffer)
  out.set([137,80,78,71,13,10,26,10])
  let pos=8
  function chunk(name,data){
    view.setUint32(pos,data.length)
    out.set(strToU8(name),pos+4)
    out.set(data,pos+8)
    const end=pos+8+data.length
    let crc=0xffffffff
    for(let i=pos+4;i<end;i++)crc=(crc>>>8)^crcTable[(crc^out[i])&255]
    view.setUint32(end,~crc)
    pos=end+4
  }
  const header=new Uint8Array(13),dimensions=new DataView(header.buffer)
  dimensions.setUint32(0,width)
  dimensions.setUint32(4,height)
  header.set([8,channels===1?0:2],8)
  chunk('IHDR',header)
  chunk('IDAT',compressed)
  chunk('IEND',new Uint8Array())
  return out
}

// Differentiate the two strips independently. PNG row indices run down
// while tangent +Y runs up. Height amplitude is artistic, in chart texels.
const amplitude=1
function normals(h){
  const rgb=new Uint8Array(3*h.length)
  for(let i=0;i<h.length;i++){
    const x=i%width,y=Math.floor(i/width)%(height/2)
    const l=x?1:0,r=x<width-1?1:0,t=y?1:0,b=y<height/2-1?1:0
    const nx=amplitude*(h[i-l]-h[i+r])/((l+r)*255)
    const ny=amplitude*(h[i+b*width]-h[i-t*width])/((t+b)*255)
    const scale=127.5/Math.hypot(nx,ny,1)
    rgb[3*i]=Math.round(127.5+scale*nx)
    rgb[3*i+1]=Math.round(127.5+scale*ny)
    rgb[3*i+2]=Math.round(127.5+scale)
  }
  return rgb
}

export async function exportLipMaps(look){
  const {bytes,source}=unpackLipMap(look?.lipMap)
  const files={},controls={}
  for(const c of [...appearanceControls,...accents]){
    if(c.group!=='Lips')continue
    const value=look[c.id]??c.default??0
    if(c.type==='color'?typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value):!Number.isFinite(value))
      throw Error('Invalid lip appearance setting')
    controls[c.id]=value
  }
  for(const [channel,name] of ['height','pigment-variation','roughness','wetness'].entries()){
    const plane=new Uint8Array(width*height)
    for(let i=0;i<plane.length;i++)plane[i]=bytes[4*i+channel]
    files[name+'.png']=png(plane,1)
    if(channel===0)files['normal.png']=png(normals(plane),3)
  }
  const metadata={
    format:'Humanoit lip detail',version:1,source,width,height,
    uv:{origin:'top left',u:'Character right to character left',
      v:'Upper rim to upper contact in rows 0–127, lower contact to lower rim in rows 128–255'},
    interpretation:'Linear data, raw chart before material controls. Colors are sRGB tint settings. All detail is estimated in artistic units.',
    maps:{
      'height.png':'128 neutral, higher values raised',
      'normal.png':{space:'OpenGL tangent +Y up',derivedFrom:'height.png',fullRangeTexels:amplitude},
      'pigment-variation.png':'128 neutral, higher values deepen pigment',
      'roughness.png':'128 neutral, higher values increase roughness',
      'wetness.png':'0 dry, 255 wet'
    },
    controls
  }
  files['material.json']=strToU8(JSON.stringify(metadata,null,2))
  return new Blob([zipSync(files,{level:0})],{type:'application/zip'})
}
