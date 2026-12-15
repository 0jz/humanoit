import {web} from '../../platform/host.js'
import {currentCompanion,ensureCompanion} from '../../platform/companion.js'
import {attr,button,div,h,info,span,toggle} from '../ui.js'

export function mcpPage(session){
  const status=attr(span('mcp-status'),{role:'status'})
  const message=attr(info(''),{'aria-live':'polite'})
  const permission=toggle('Allow editor control',session.control,()=>{})
  const control=permission.querySelector('input')
  const lifetime=new AbortController()
  const action=button('Enable MCP',async()=>{
    if(session.enabled)return session.disable()
    if(web){
      if(!await ensureCompanion('mcp',{signal:lifetime.signal}))return
      session.enable(control.checked,currentCompanion().services.mcp)
    }else session.enable(control.checked)
  },'Link2','secondary')
  const copy=button('Copy instructions',async()=>{
    const line=session.pairingLine()
    if(!line)return
    try{
      await navigator.clipboard.writeText(line)
      message.textContent='Copied. Paste into your trusted local assistant.'
    }catch{
      manual.value=line
      manual.hidden=false
      manual.select()
      message.textContent='Copy the selected line and paste it into your local assistant.'
    }
  },'Copy','primary')
  const manual=attr(h('textarea'),{readonly:true,'aria-label':'One-time pairing instructions'})
  const pair=div('mcp-pair',h('h3','','Pair your assistant'),
    info('Paste the instructions into an MCP client on this computer. The one-time code expires in five minutes. Only share it with a trusted assistant.'),
    copy,manual,message)
  const content=div('mcp-page',
    div('setting-row',div('',h('h3','','Local connection'),status),action),
    div('setting-check',permission,info('By default the assistant can inspect the active panel and colors. Allow control to open panels and make undoable edits to hair and garment colors.')),
    info((web?'Companion includes the server and guide. The instructions include the local installation path.':
      'Requires a local Humanoit checkout with Node.js and dependencies installed.')+
      ' The bridge has no tools for files, keys, saving or export.'),
    pair,info('Session controls take effect immediately. Switching projects or reloading disconnects the assistant.'))
  function refresh(){
    status.textContent=session.status
    control.disabled=session.enabled
    action.lastElementChild.textContent=session.enabled?'Disable MCP':'Enable MCP'
    pair.hidden=!session.enabled||session.paired
    manual.hidden=true
    manual.value=message.textContent=''
  }
  refresh()
  session.changes.addEventListener('change',refresh)
  return {id:'mcp',title:'AI assistant (MCP)',scope:'This session',fields:[],content,
    aliases:'llm agent automation bridge model context protocol',
    dispose:()=>{lifetime.abort();session.changes.removeEventListener('change',refresh)}}
}
