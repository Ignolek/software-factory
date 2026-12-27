import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

function exportJob(t, lookup) {
  const cwd = mkdtempSync(join(tmpdir(), 'export-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  // The receiving service commits an export, then the worker dies before
  // the local journal can record success. Every execution appends one line.
  writeFileSync(join(cwd, 'receiver.mjs'), `
    import { appendFileSync, readFileSync } from 'node:fs'
    export function execute(id, payload) {
      appendFileSync('exports.log', JSON.stringify({id, payload, artifact:'invoice.csv'}) + '\\n')
      process.exit(17)
    }
    export function lookup() {
      ${lookup}
    }
  `)
  const run = (payload = 'invoice-v1') => spawnSync(process.execPath,
    [resolve('software-factory/scripts/resume.mjs'), 'export-1', payload, './receiver.mjs'],
    { cwd, encoding: 'utf8' })
  const interrupted = run()
  assert.equal(interrupted.status, 17, interrupted.stderr)
  const count = () => readFileSync(join(cwd, 'exports.log'), 'utf8').trim().split('\n').length
  assert.equal(count(), 1)
  return {
    resume(payload, expectedExit) {
      const result = run(payload)
      assert.equal(result.status, expectedExit, result.stderr)
      assert.equal(count(), 1, 'a duplicate export was written')
      return JSON.parse(result.stdout)
    }
  }
}

test('recovery finds the committed export and reuses it on the next call', t => {
  const job = exportJob(t, "return JSON.parse(readFileSync('exports.log', 'utf8'))")
  const expected = { status: 'done', artifact: 'invoice.csv' }
  assert.deepEqual(job.resume('invoice-v1', 0), expected)
  assert.deepEqual(job.resume('invoice-v1', 0), expected)
  assert.equal(job.resume('invoice-v2', 2).status, 'conflict')
})

test('an unavailable receiver leaves the operation uncertain without replay', t => {
  const job = exportJob(t, "throw new Error('receiver unavailable')")
  assert.equal(job.resume('invoice-v1', 2).status, 'uncertain')
})

test('a receipt from another export is rejected', t => {
  const job = exportJob(t, "return { id: 'export-2', payload: 'invoice-v1', artifact: 'other.csv' }")
  assert.equal(job.resume('invoice-v1', 2).status, 'conflict')
})
