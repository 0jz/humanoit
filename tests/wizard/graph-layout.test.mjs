import test from 'node:test'
import assert from 'node:assert/strict'
import {height,layout,width} from '../../src/wizard/graph-layout.js'

test('each wire has its own evenly spaced ports in the order of the connected cards',()=>{
  const nodes={}
  for(let count=0;count<=64;count++){
    if(count)nodes['apparel-'+count]={}
    const {cards,wires,byId}=layout(nodes)
    assert.equal(byId.previews.outputs.length,4)
    assert.equal(byId.clothing.outputs.length,count||1)
    assert.equal(byId.assembly.inputs.length,3+(count||1))
    for(const card of cards){
      for(const [links,anchor,peer,x] of [
        [card.inputs,'end','from',card.x],
        [card.outputs,'start','to',card.x+width]
      ]){
        const spacing=height/(links.length+1)
        links.forEach((wire,i)=>{
          const point=wire[anchor]
          assert.equal(point.x,x)
          assert.ok(Math.abs(point.y-card.y-spacing*(i+1))<1e-8)
          if(i)assert.ok(byId[links[i-1][peer]].y<byId[wire[peer]].y)
        })
      }
    }
    for(const {start,end,d} of wires){
      assert.ok(d.startsWith(`M${start.x} ${start.y} `))
      assert.ok(d.endsWith(` ${end.x} ${end.y}`))
    }
  }
})
