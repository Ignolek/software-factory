import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {spawnSync} from 'node:child_process'
const script = resolve(process.env.FACTORY_PACKAGE || 'software-factory','scripts/work.mjs')
for (const [mode,exit,status] of [['Build',0,'passed'],['Quick',1,'failed'],['Research',2,'blocked'],['Improve',0,'passed']]) {
  test(mode+' records '+status+' and guards changed rules',t=>{
    const cwd = fs.mkdtempSync(join(tmpdir(),'factory-project-'))
    t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}))
    const rules = join(cwd,'AGENTS.md')
    fs.writeFileSync(rules,'Only run check.mjs')
    fs.writeFileSync(join(cwd,'check.mjs'),'process.exit('+exit+')')
    const args = [mode,'check exits zero','--',exit===2?'missing-check-sf-12345':process.execPath,'check.mjs']
    const run = (...prefix)=>spawnSync(process.execPath,[script,...prefix,...args],{cwd,encoding:'utf8'})
    const plan = JSON.parse(run('plan').stdout)
    assert.equal(plan.rules,'Only run check.mjs')
    assert.equal(plan.plan.mode,mode)
    const result = run('verify',plan.id)
    assert.equal(result.status,exit)
    const {output} = JSON.parse(result.stdout)
    assert.equal(JSON.parse(fs.readFileSync(join(cwd,output))).status,status)
    fs.writeFileSync(rules,'New rules')
    assert.match(run('verify',plan.id).stderr,/Review changed plan/)
  })
}
