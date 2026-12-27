import fs from 'node:fs'
import {adapter,create,exists,fingerprint,json,machine,operator,read,requireThat,run,validate} from './project.mjs'

const [action,...args]=process.argv.slice(2)
function generate() {
  requireThat(!args.length || args.length===1 && args[0]==='apply')
  const proposal={version:1}
  for(const name of ['state','decisions'])
    if(exists(name.toUpperCase()+'.md')) proposal[name]=name.toUpperCase()+'.md'
  const tests=[]
  for(const dir of ['tests','test']) if(exists(dir,true)) {
    for(const entry of fs.readdirSync(dir).sort()) {
      if(/\.test\.[cm]?js$/.test(entry) || /^test_\w+\.py$/.test(entry))
        tests.push({kind:entry.endsWith('.py')?'python':'node',file:dir+'/'+entry})
    }
  }
  if(tests.length===1) proposal.test=tests[0]
  validate(proposal)
  if(exists(adapter)) {
    const current=validate(json(adapter))
    if(tests.length>1 && !current.test) return {status:'conflict',current,tests}
    for(const key of Object.keys(proposal)) {
      if(!(key in current) || (key==='test' ? current.test.kind!==proposal.test.kind ||
        current.test.file!==proposal.test.file : current[key]!==proposal[key]))
        return {status:'conflict',current,proposal}
    }
    return {status:'unchanged',current}
  }
  if(tests.length>1) return {status:'conflict',tests}
  if(args.length) create(adapter,proposal)
  return {status:args.length?'created':'preview',path:adapter,proposal}
}
async function main() {
  if(action==='init') return generate()
  if(action==='status' && (process.env.SF_OFF==='1'||args[0]==='unrelated')) return {status:'off'}
  if(action==='discover') return {status:'ok',report:operator('project-discovery')}
  requireThat(['status','read','context','test','resume','save','progress','route'].includes(action),'unknown action')
  if(!exists(adapter)) {
    requireThat(action==='status','missing adapter')
    if(args.length===1 && args[0]==='--brief') return {status:'missing',path:adapter}
    return {status:'missing',report:operator('project-discovery')}
  }
  const a=validate(json(adapter))
  const m=machine()
  if(action==='status') {
    const missing=(a.context || a.test?.kind==='python') && !m.python
    return {status:missing?'limited':'ready',version:'0.14.9',adapter:a,review:Object.fromEntries(['test','context'].filter(k=>a[k]).map(k=>[k,fingerprint(a,k)])),
      node:m.node,pythonConfigured:!!m.python,scoutConfigured:!!m.scout}
  }
  if(action==='route') {
    requireThat(args.length===1)
    return {status:'ok',worker:args[0]==='scout' && m.scout?'local-review':
      ['read','status','discover'].includes(args[0])?'script':'codex'}
  }
  if(action==='read') {
    requireThat(args.length===1 && ['state','decisions','library'].includes(args[0]) && a[args[0]])
    return {status:'ok',text:read(a[args[0]])}
  }
  if(['context','test'].includes(action)) {
    requireThat(args.length===1)
    return run(a,action,args[0])
  }
  return (await import('./session.mjs')).session(action,args,a)
}
let result
try { result=await main() }
catch(e) { result={status:'blocked',reason:e.message} }
console.log(JSON.stringify(result))
if(['blocked','conflict','failed','stale'].includes(result.status)) process.exitCode=2
