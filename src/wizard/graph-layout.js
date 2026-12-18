// Positions are in scene coordinates. Wires and their two sockets share the
// same anchors, so moving or zooming the canvas never changes the alignment.
export const width=420,height=570,pitch=width+130
const row=height+46
const branches=['body','head','hair','clothing']

export function layout(nodes){
  const pieces=Object.keys(nodes).filter(id=>id.startsWith('apparel-'))
  const cards=[],wires=[]
  // Only grow the two garment gutters when many parallel runs need space.
  const gutter=Math.max(pitch-width,60+16*(pieces.length-1))
  const garmentPitch=pieces.length?width+gutter:0
  const assemblyX=3*pitch+garmentPitch
  function place(id,x,line){
    cards.push({id,x,y:line*row,inputs:[],outputs:[]})
  }
  place('ideation',0,0)
  place('previews',pitch,0)
  branches.forEach((id,i)=>place(id,2*pitch,i-1))
  pieces.forEach((id,i)=>place(id,2*pitch+garmentPitch,2+i))
  place('assembly',assemblyX,0)
  place('result',assemblyX+pitch,0)
  const byId=Object.fromEntries(cards.map(card=>[card.id,card]))
  function link(from,to){
    const wire={from,to}
    wires.push(wire)
    byId[from].outputs.push(wire)
    byId[to].inputs.push(wire)
  }
  link('ideation','previews')
  for(const id of branches){
    link('previews',id)
    if(id!=='clothing'||!pieces.length)link(id,'assembly')
  }
  for(const id of pieces){
    link('clothing',id)
    link(id,'assembly')
  }
  link('assembly','result')

  // Each side distributes its own sockets in the order of the opposite cards.
  for(const card of cards){
    for(const [side,links,peer] of [['start',card.outputs,'to'],['end',card.inputs,'from']]){
      const spacing=height/(links.length+1)
      links.sort((a,b)=>byId[a[peer]].y-byId[b[peer]].y)
      links.forEach((wire,i)=>{
        const top=(i+1)*spacing
        wire[side]={x:card.x+(side==='start'?width:0),y:card.y+top,top,spacing}
      })
    }
  }
  route(wires,gutter)
  return {cards,wires,byId,pieces,right:byId.result.x+width,top:-row,bottom:row*(1+Math.max(1,pieces.length))+height}
}

function route(wires,gutter){
  const runs=new Map()
  for(const wire of wires){
    const {start:a,end:b}=wire
    const gap=b.x-a.x,dy=b.y-a.y
    if(gap>gutter||Math.abs(dy)<height*.3){
      const bend=gap*.5
      wire.d=`M${a.x} ${a.y} C${a.x+bend} ${a.y} ${b.x-bend} ${b.y} ${b.x} ${b.y}`
      continue
    }
    // Tall curves otherwise lie on top of one another in the middle of a
    // gutter. Give each run its own lane, with a smooth turn at each end.
    const key=a.x+':'+Math.sign(dy)
    if(!runs.has(key))runs.set(key,[])
    runs.get(key).push(wire)
  }
  for(const group of runs.values()){
    group.sort((a,b)=>a.start.y-b.start.y)
    group.forEach((wire,i)=>{
      const {start:a,end:b}=wire
      const gap=b.x-a.x,dy=b.y-a.y,sign=Math.sign(dy)
      const step=Math.min(32,(gap-60)/Math.max(1,group.length-1))
      const lane=(a.x+b.x)/2+sign*((group.length-1)/2-i)*step
      const turn=sign*Math.min(Math.abs(dy)/2,150)
      wire.d=`M${a.x} ${a.y} C${lane} ${a.y} ${lane} ${a.y+turn*.35} ${lane} ${a.y+turn} `+
        `L${lane} ${b.y-turn} C${lane} ${b.y-turn*.35} ${lane} ${b.y} ${b.x} ${b.y}`
    })
  }
}
