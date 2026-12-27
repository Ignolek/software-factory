import {shape,requireThat as need} from './project.mjs'
import {history,portfolio,records} from './history.mjs'
import {suggest} from './suggest.mjs'
import {task as measure} from './economy.mjs'

async function request(fields) {
  const chunks=[]
  let bytes=0
  for await(const chunk of process.stdin) {
    need((bytes+=chunk.length)<=2*1024*1024)
    chunks.push(chunk)
  }
  const input=JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,''))
  shape(input,fields)
  return input
}

// Attempts are selected explicitly. The envelope never identifies a log to read.
function task({runs,job}) {
  need(Array.isArray(runs) && runs.length && runs.length<=4096 && new Set(runs).size===runs.length)
  need(Array.isArray(job?.parts) && job.parts.length===runs.length)
  const ids=new Set(runs)
  need(job.parts.every(p=>ids.has(p.id) && [true,false,undefined].includes(p.shared)))
  const usage=measure(job)
  need(['partial','complete'].includes(usage.status))
  const attempts=records().rows.filter(row=>ids.has(row.run))
  need(attempts.length===runs.length)
  let commandMs=0,activeMs=0,finish=attempts[0].start
  for(const row of attempts) {
    commandMs+=row.ms
    activeMs+=Math.max(0,row.end-Math.max(finish,row.start))
    finish=Math.max(finish,row.end)
  }
  const spanMs=finish-attempts[0].start
  const measured=usage.status==='complete' && job.parts.every(p=>p.scope==='disjoint' && !p.shared)
  const turnMs=measured?job.parts.reduce((n,p)=>n+p.turn.ms,0):null
  need([commandMs,activeMs,spanMs].every(Number.isSafeInteger) && (!measured || Number.isSafeInteger(turnMs)))
  const lastPassed=attempts.every(r=>r.end!==finish || r.status==='passed')
  return {status:measured?'ok':'partial',attempts:attempts.length,commandMs,spanMs,activeMs,turnMs,
    accepted:usage.accepted,lastPassed,measuredAttempts:job.parts.filter(p=>p.turn?.status==='complete' && p.scope==='disjoint' && !p.shared).length,
    tokens:measured?usage.known.total:null,uncached:measured?usage.uncached:null,cost:null,
    comparable:measured && usage.comparable && lastPassed}
}

async function main([action,...args]) {
  need(!args.length && process.env.SF_OFF!=='1')
  switch(action) {
    case 'history':return history()
    case 'portfolio':return portfolio((await request(['roots'])).roots)
    case 'suggest':return {status:'ok',files:suggest((await request(['files'])).files)}
    case 'task':return task(await request(['runs','job']))
    default:throw Error()
  }
}
try {
  const result=await main(process.argv.slice(2))
  console.log(JSON.stringify(result))
  if(result.status==='partial') process.exitCode=1
} catch {
  console.log(JSON.stringify({status:'blocked',reason:'invalid request or unavailable history'}))
  process.exitCode=2
}
