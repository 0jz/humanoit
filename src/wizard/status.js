// Copying instructions is a local handoff, not evidence of agent work.
// Keep the underlying ready state available for the agent's first write.
export function nodePhase(state,node){
  const {status}=node
  if(state.paused&&['ready','working','review'].includes(status))return 'paused'
  if(status==='ready'&&node.decision==='rejected')return 'rejected'
  if(node.id==='ideation'&&status==='ready'&&!node.summary&&!node.outputs.master){
    if(state.instructionsCopied)return state.started?'waiting':'copied'
    if(state.started)return 'handoff'
  }
  return status
}

export const phases={
  locked:{label:'Locked',color:'#645b54'},
  ready:{label:'Ready',color:'#86bebf'},
  handoff:{label:'Copy instructions',color:'#94bbff'},
  copied:{label:'Instructions copied',color:'#ff9f47'},
  waiting:{label:'Waiting for agent',color:'#ff9f47'},
  working:{label:'In progress',color:'#59a9ff'},
  review:{label:'Needs review',color:'#ffd363'},
  paused:{label:'Paused',color:'#c6a4ff'},
  rejected:{label:'Rejected',color:'#ff7870'},
  error:{label:'Needs attention',color:'#ff8077'},
  approved:{label:'Approved',color:'#76d7a0'},
  done:{label:'Complete',color:'#76d7a0'}
}

export function workflowLabel(state){
  const nodes=Object.values(state.nodes)
  const count=status=>nodes.filter(n=>n.status===status).length
  if(state.paused)return 'Paused'
  if(state.nodes.result.status==='approved')return 'Approved'
  if(!state.started)return state.instructionsCopied?'Instructions copied · Add references':'Add references to start'
  const rejected=nodes.filter(n=>nodePhase(state,n)==='rejected')
  if(rejected.length)return rejected.length===1?rejected[0].title+' rejected':rejected.length+' rejected'
  if(count('error'))return count('error')===1?'1 needs attention':count('error')+' need attention'
  if(count('review'))return count('review')+' awaiting review'
  if(count('working'))return count('working')+' in progress'
  const first=nodePhase(state,state.nodes.ideation)
  if(first==='handoff')return 'References saved · Copy LLM instructions'
  if(first==='waiting')return 'Instructions copied · Waiting for agent'
  if(count('paused'))return 'Steps paused'
  return 'Waiting for agent'
}
