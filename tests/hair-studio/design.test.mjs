import test from 'node:test'
import assert from 'node:assert/strict'
import {families,designSchema} from '../../src/hair-studio/design/schema.js'
import {designHair,finishDesign} from '../../src/hair-studio/design/fit.js'
import {authorHair} from '../../src/hair-studio/author.js'
import {authorArchive} from '../../scripts/fit/author-hair.mjs'
import {readStyle} from '../../src/hair-studio/bake.js'
import {commands,permission} from '../../src/automation/protocol.js'

for(const family of families)test('fit editable '+family,()=>{
  const design={family,fringe:'wispy',tuck:'left',rootLength:23}
  const {recipe}=designHair(design)
  const {data,groom}=authorHair(recipe)
  assert.equal(data.src.length,480*72)
  assert.equal(data.fibers.length,20000*72)
  assert.equal(groom.lockGroups.length,recipe.locks.length)
  assert.ok(recipe.locks.length<=128)
  assert.deepEqual(designHair(design).recipe,recipe)
})
test('fit measured edges independently, preserving root points and explicit paths',()=>{
  const lock={name:'Tendril',points:[[21,96,44],[50,81,74],[74,-45,103]],width:7,depth:6}
  const base={family:'waves',locks:[lock]}
  const spec={...base,front:[[30,-121,113],[-80,-119,118]],profile:[[-50,-121,115]]}
  const fitted=designHair(spec),raw=designHair(base)
  for(const key of ['front','profile'])assert.ok(fitted[key].after.meanMm<fitted[key].before.meanMm)
  assert.deepEqual(fitted.recipe.locks.at(-1),lock)
  assert.deepEqual(fitted.recipe.locks.map(l=>l.points[0]),raw.recipe.locks.map(l=>l.points[0]))
  assert.deepEqual(fitted.front,designHair({...spec,profile:[]}).front)
})
test('left ends cannot pull missing right tips across the center',()=>{
  const fit=designHair({family:'bob',ends:[-210,-110],backEnd:-105,front:[[-160,-98,100]]})
  assert.equal(fit.front.before.rows[0][2],null)
  assert.equal(fit.front.after.uncovered,1)
  assert.equal(fit.front.after.rows[0][2],null)
})
test('archive contains editable finish, constraints and multiple original groups',()=>{
  const spec={family:'bob',width:41,gloss:19,frizz:8,tipFullness:49}
  const style=readStyle(authorArchive(designHair(spec).recipe,g=>finishDesign(g,spec)))
  assert.equal(style.groom.gloss,19)
  assert.equal(style.groom.width,41)
  assert.ok(style.groom.lockGroups.length>50)
})
test('reject invalid designs and enforce MCP grants and tokens',()=>{
  for(const input of [{family:'other'},{family:'bob',path:'x'},{family:'bob',front:[[0,10,-5]]},{family:'crop',part:90}])
    assert.ok(!designSchema.safeParse(input).success)
  assert.throws(()=>designHair({family:'waves',omit:['Typo']}))
  for(const name of ['humanoit_design_hair','humanoit_apply_hair_design','humanoit_fit_hair_groups']){
    assert.equal(permission(name),'files')
    assert.equal(commands[name].inputSchema.safeParse({}).success,false)
  }
})

test('MCP advertises executable hair tools, offline help and an agent prompt',async t=>{
  const {Client}=await import('@modelcontextprotocol/sdk/client/index.js')
  const {StdioClientTransport}=await import('@modelcontextprotocol/sdk/client/stdio.js')
  const client=new Client({name:'hair-test',version:'1'})
  t.after(()=>client.close())
  await client.connect(new StdioClientTransport({command:process.execPath,args:['mcp/server.mjs','http://127.0.0.1:5984']}))
  const {tools}=await client.listTools()
  const {contents}=await client.readResource({uri:'humanoit://hair'})
  const {messages}=await client.getPrompt({name:'hair'})
  for(const name of ['humanoit_design_hair','humanoit_apply_hair_design','humanoit_fit_hair_groups']){
    assert.ok(tools.some(tool=>tool.name===name))
    assert.ok(contents[0].text.includes(name))
    assert.ok(messages[0].content.text.includes(name))
  }
})
