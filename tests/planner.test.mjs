import test from 'node:test'
import assert from 'node:assert/strict'
import { plan } from '../software-factory/scripts/planner.mjs'

test('overlapping writes are ordered, independent work stays ready', () => {
  const { tasks } = plan({ tasks: [
    { id: 'build', kind: 'implement', writes: ['src'] },
    { id: 'edit', kind: 'implement', writes: ['src/routes.mjs'] },
    { id: 'docs', kind: 'document', writes: ['README.md'] }
  ] })
  assert.deepEqual(tasks.map(t => t.needs), [[], ['build'], []])
})

test('a dependency cycle is rejected before dispatch', () => {
  assert.throws(() => plan({ tasks: [
    { id: 'build', kind: 'implement', needs: ['review'] },
    { id: 'review', kind: 'review', needs: ['build'] }
  ] }), /cycle/)
})

test('a read-only task cannot declare writes', () => {
  assert.throws(() => plan({ tasks: [
    { id: 'scan', kind: 'audit', writes: ['src'] }
  ] }), /invalid declaration/)
})
