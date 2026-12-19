import { describe, it, expect } from 'vitest'
import { canTransition, LEGAL_TRANSITIONS, WORKER_SETTABLE } from './applyStates'

describe('apply state machine', () => {
  it('allows every legal transition from the table', () => {
    for (const [from, tos] of Object.entries(LEGAL_TRANSITIONS)) {
      for (const to of tos) expect(canTransition(from, to), `${from}→${to}`).toBe(true)
    }
  })

  it('rejects the dangerous jumps', () => {
    expect(canTransition('queued', 'applied')).toBe(false)       // no skipping human review
    expect(canTransition('queued', 'ready_to_submit')).toBe(false)
    expect(canTransition('failed', 'filling')).toBe(false)       // retry goes via queued
    expect(canTransition('applied', 'queued')).toBe(false)       // terminal
    expect(canTransition('expired', 'queued')).toBe(false)       // terminal
    expect(canTransition('ready_to_submit', 'filling')).toBe(false)
  })

  it('rejects unknown states on either side', () => {
    expect(canTransition('nonsense', 'claimed')).toBe(false)
    expect(canTransition('queued', 'nonsense')).toBe(false)
    expect(canTransition('', '')).toBe(false)
  })

  it('worker can never set applied or expired (human/cron only)', () => {
    expect(WORKER_SETTABLE.has('applied' as never)).toBe(false)
    expect(WORKER_SETTABLE.has('expired' as never)).toBe(false)
    expect(WORKER_SETTABLE.has('claimed' as never)).toBe(false)
    expect(WORKER_SETTABLE.has('queued' as never)).toBe(false)
    expect(WORKER_SETTABLE.has('filling' as never)).toBe(true)
    expect(WORKER_SETTABLE.has('ready_to_submit' as never)).toBe(true)
    expect(WORKER_SETTABLE.has('failed' as never)).toBe(true)
  })
})
