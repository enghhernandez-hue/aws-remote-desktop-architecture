// Offline teaching model. Every input represents trusted server-side state.
export type Grant = {
  tenant: string
  technician: string
  property: string
  actions: readonly string[]
  expiresAt: number
  revoked: boolean
}

export type Scenario = {
  tenant: string
  technician: string
  activeMember: boolean
  remoteEnabled: boolean
  role: string
  now: number
  grants: readonly Grant[]
}

type Device = { tenant: string, property: string, id: string }
const inventory: Device[] = [
  { tenant: 'harbor', property: 'north', id: 'north-pc' },
  { tenant: 'harbor', property: 'south', id: 'south-pc' },
  { tenant: 'ridge', property: 'north', id: 'ridge-pc' },
]

export const example: Scenario = {
  tenant: 'harbor', technician: 'ana', activeMember: true,
  remoteEnabled: true, role: 'technician', now: 100,
  grants: [{
    tenant: 'harbor', technician: 'ana', property: 'north',
    actions: ['request-session', 'desktop'], expiresAt: 120, revoked: false,
  }],
}

// Only the technician's attended desktop request is modeled here.
export function evaluate(s: Scenario, deviceId: string) {
  if (s.activeMember !== true || s.role !== 'technician') return 'hidden'
  const device = inventory.find(d => d.tenant === s.tenant && d.id === deviceId)
  if (!device) return 'hidden'

  const grant = s.grants.find(g =>
    g.tenant === s.tenant && g.technician === s.technician &&
    g.property === device.property && g.revoked === false &&
    Number.isFinite(s.now) && Number.isFinite(g.expiresAt) && s.now < g.expiresAt
  )
  if (!grant) return 'hidden'
  if (s.remoteEnabled !== true) return 'module-disabled'
  if (!grant.actions.includes('request-session') || !grant.actions.includes('desktop')) {
    return 'forbidden'
  }
  return 'approval-required'
}

if (import.meta.main) {
  for (const id of ['north-pc', 'south-pc', 'ridge-pc', 'missing-pc']) {
    console.log(id, evaluate(example, id))
  }
  console.log('north-pc at expiry', evaluate({ ...example, now: 120 }, 'north-pc'))
}
