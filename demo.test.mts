import { test } from 'node:test'
import { strictEqual as equal } from 'node:assert'
import { evaluate, example, type Grant, type Scenario } from './demo.mts'

const north = (patch: Partial<Scenario>) => evaluate({ ...example, ...patch }, 'north-pc')
const grant = (patch: Partial<Grant>) => ({ ...example.grants[0]!, ...patch })

test('an eligible request still needs approval', () => {
  equal(north({}), 'approval-required')
})
test('another building, another tenant and a missing device look alike', () => {
  for (const id of ['south-pc', 'ridge-pc', 'missing-pc']) {
    equal(evaluate(example, id), 'hidden')
  }
})
test('a tenant change invalidates an otherwise matching grant', () => {
  equal(evaluate({ ...example, tenant: 'ridge' }, 'ridge-pc'), 'hidden')
})
test('a colleague cannot borrow the assignment', () => {
  equal(north({ technician: 'luis' }), 'hidden')
})
test('membership, role and current assignment are required', () => {
  equal(north({ activeMember: false }), 'hidden')
  equal(north({ role: 'unknown' }), 'hidden')
  equal(north({ grants: [] }), 'hidden')
  equal(north({ grants: [grant({ revoked: true })] }), 'hidden')
})
test('the expiry instant is outside the grant', () => {
  equal(north({ now: 119 }), 'approval-required')
  equal(north({ now: 120 }), 'hidden')
  equal(north({ now: Number.NaN }), 'hidden')
})
test('an assignment cannot activate a commercial module', () => {
  equal(north({ remoteEnabled: false }), 'module-disabled')
})
test('permissions from different buildings cannot be combined', () => {
  const request = grant({ actions: ['request-session'] })
  const desktop = grant({ property: 'south', actions: ['desktop'] })
  equal(north({ grants: [request, desktop] }), 'forbidden')
  equal(north({ grants: [grant({ actions: ['desktop'] })] }), 'forbidden')
})
