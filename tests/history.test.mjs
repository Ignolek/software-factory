import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

test('two green checks can disagree on the original acceptance example', () => {
  const demo = spawnSync(process.execPath, ['examples/compare.mjs'], { encoding: 'utf8' })
  assert.equal(demo.status, 0, demo.stderr)
  assert.match(demo.stdout, /implementation +failed -> passed +otherOnly +free at \$50\? yes/)
  assert.match(demo.stdout, /test +failed -> passed +testOnly +free at \$50\? no/)
})

test('an input changed during a successful command blocks its verification', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'drift-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  writeFileSync(join(cwd, 'file.txt'), 'before')
  writeFileSync(join(cwd, 'check.mjs'),
    "import {writeFileSync} from 'node:fs'\nwriteFileSync('file.txt', 'after')\n")
  const env = {
    ...process.env, SF_INPUTS: '["file.txt","check.mjs"]',
    SF_ENGINE: process.version, SF_EXPERIMENT: 'input-drift'
  }
  const run = (...args) => spawnSync(process.execPath,
    [resolve('software-factory/scripts/work.mjs'), ...args, 'Quick', 'Check stable input',
      '--', process.execPath, 'check.mjs'], { cwd, env, encoding: 'utf8' })
  const plan = run('plan')
  assert.equal(plan.status, 0, plan.stderr)
  const result = run('verify', JSON.parse(plan.stdout).id)
  assert.equal(result.status, 2, result.stderr)
  const { output } = JSON.parse(result.stdout)
  const receipt = JSON.parse(readFileSync(join(cwd, output), 'utf8'))
  assert.equal(receipt.exit, 0)
  assert.equal(receipt.status, 'blocked')
  assert.equal(receipt.reason, 'INPUT_CHANGED')
})
