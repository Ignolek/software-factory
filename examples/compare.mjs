// Run two independent revisions against the same free-shipping rule.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const scripts = fileURLToPath(new URL('../software-factory/scripts/', import.meta.url))
const rule = 'Free shipping starts at $50'
const broken = 'export const free = total => total > 50\n'
const fixed  = 'export const free = total => total >= 50\n'
const testAt = total =>
  `import { free } from './shipping.mjs'\nprocess.exitCode = free(${total}) ? 0 : 1\n`

function compare(edit) {
  const cwd = mkdtempSync(join(tmpdir(), 'shipping-'))
  const env = {
    ...process.env,
    SF_INPUTS: JSON.stringify(['shipping.mjs', 'shipping.test.mjs']),
    SF_ENGINE: process.version,
    SF_EXPERIMENT: 'shipping-boundary'
  }
  delete env.SF_LIBRARY
  function cli(script, args, expectedExit = 0) {
    const run = spawnSync(process.execPath, [join(scripts, script), ...args],
      { cwd, env, encoding: 'utf8' })
    if (run.error) throw run.error
    assert.equal(run.status, expectedExit, run.stderr || run.stdout)
    return JSON.parse(run.stdout)
  }

  try {
    const write = (name, code) => writeFileSync(join(cwd, name), code)
    write('shipping.mjs', broken)
    write('shipping.test.mjs', testAt(50))

    const check = ['Build', rule, '--', process.execPath, 'shipping.test.mjs']
    const { id } = cli('work.mjs', ['plan', ...check])
    const first = cli('work.mjs', ['verify', id, ...check], 1)
    if (edit === 'implementation') write('shipping.mjs', fixed)
    else write('shipping.test.mjs', testAt(51))
    const second = cli('work.mjs', ['verify', id, ...check])

    const history = cli('insights.mjs', ['history'])
    const [episode] = history.episodes
    assert.equal(episode.status, 'recovered')
    assert.equal(history.checks.length, edit === 'test' ? 1 : 0)
    assert.notEqual(first.evidenceId, second.evidenceId)

    // Independent acceptance check. Its boundary stays at $50 in both cases.
    const probe = "import { free } from './shipping.mjs'; console.log(free(50))"
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', probe],
      { cwd, encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr)
    return {
      edit, checks: [first.status, second.status].join(' -> '),
      change: episode.change, freeAt50: JSON.parse(result.stdout)
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}

console.log(rule)
for (const edit of ['implementation', 'test']) {
  const { checks, change, freeAt50 } = compare(edit)
  console.log(`${edit.padEnd(15)}  ${checks}  ${change.padEnd(9)}  free at $50? ${freeAt50 ? 'yes' : 'no'}`)
}
