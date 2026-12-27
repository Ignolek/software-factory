import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

function scheduler(t, request) {
  const cwd = mkdtempSync(join(tmpdir(), 'scheduler-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  writeFileSync(join(cwd, 'index.mjs'), 'export const limit = 50\n')
  function call(expected, ...args) {
    const run = spawnSync(process.execPath, [resolve('software-factory/scripts/orchestrate.mjs'), ...args],
      { cwd, encoding: 'utf8', input: JSON.stringify(request) })
    assert.equal(run.status, expected, run.stderr || run.stdout)
    return JSON.parse(run.stdout)
  }
  const { hash } = call(0, 'plan')
  const snapshots = () => readdirSync(join(cwd, '.factory', 'v068', 'orchestration', hash))
  return { call, hash, snapshots }
}

test('two searches share one process and resume only reads the journal', t => {
  const { call, hash, snapshots } = scheduler(t, {
    tasks: [
      { id: 'a', kind: 'search', query: 'limit' },
      { id: 'b', kind: 'search', query: 'export' }
    ]
  })
  const result = call(0, 'run', hash)
  assert.equal(result.status, 'complete')
  assert.equal(result.used.calls, 2)
  assert.equal(result.used.processes, 1)
  assert.deepEqual(result.failed, [])
  for (const task of result.tasks) {
    assert.deepEqual(task.report.inspect.matches, [{ path: 'index.mjs', line: 1 }])
  }
  const before = snapshots()
  assert.deepEqual(call(0, 'resume', hash), result)
  assert.deepEqual(snapshots(), before)
  assert.equal(call(2, 'run', hash).status, 'blocked')
})

test('the call budget leaves dependent work pending', t => {
  const { call, hash } = scheduler(t, {
    budget: { calls: 1 },
    tasks: [
      { id: 'runtime', kind: 'runtime' },
      { id: 'scan', kind: 'audit', needs: ['runtime'] }
    ]
  })
  const result = call(1, 'run', hash)
  assert.equal(result.status, 'partial')
  assert.equal(result.limit, true)
  assert.equal(result.used.calls, 1)
  assert.deepEqual(result.pending, ['scan'])
})
