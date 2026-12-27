import fs from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { declaration, evidence } from './evidence.mjs'
import { observation, planning, feedback } from './learn.mjs'
import { suggest } from './suggest.mjs'

const args = process.argv.slice(2)
const action = args.shift()
const expected = action === 'verify' ? args.shift() : undefined
const [mode, goal, divider, executable, ...argv] = args
if (!['plan','verify'].includes(action) || !['Quick','Build','Research','Improve'].includes(mode)
    || !goal?.trim() || divider !== '--' || !executable) {
  throw Error('Usage: plan | verify <id> followed by <mode> <goal> -- <command> [args]')
}
const hash = value => createHash('sha256').update(value).digest('hex')
const rules = fs.existsSync('AGENTS.md') ? fs.readFileSync('AGENTS.md','utf8') : ''
const scope = declaration()
const plan = {mode, goal, executable, argv, rulesHash:hash(rules),scope}
const id = hash(JSON.stringify(plan))
const dir = '.factory/checks'
const file = dir+'/'+id+'.json'
if (action === 'plan') {
  fs.mkdirSync(dir,{recursive:true})
  fs.writeFileSync(file, JSON.stringify(plan))
  const learning=planning(id,plan)
  if(!scope) learning.suggestedInputs=suggest(argv,{automatic:true,executable})
  console.log(JSON.stringify({id,plan,rules,learning}))
} else {
  if (expected !== id || fs.readFileSync(file,'utf8') !== JSON.stringify(plan))
    throw Error('Review changed plan or rules before verification')
  const observed = evidence(id,scope)
  const start = performance.now()
  const result = spawnSync(executable,argv,{stdio:'inherit',timeout:120000,shell:false})
  const ms = Math.round(performance.now()-start)
  try {
    if (evidence(id,scope).evidenceId !== observed.evidenceId)
      result.error = {code:'INPUT_CHANGED'}
  } catch {
    result.error = {code:'INPUT_UNAVAILABLE'}
  }
  const status = result.error || result.signal ? 'blocked' : result.status === 0 ? 'passed' : 'failed'
  const record = {id,...observed,status,exit:result.status,reason:result.error?.code ?? result.signal,time:new Date().toISOString()}
  const run = randomUUID()
  const output = dir+'/'+run+'.json'
  record.observation = observation(record,run,ms)
  fs.writeFileSync(output,JSON.stringify(record),{flag:'wx'})
  console.log(JSON.stringify({...record,output,learning:feedback(record)}))
  process.exitCode = status === 'passed' ? 0 : status === 'blocked' ? 2 : 1
}
