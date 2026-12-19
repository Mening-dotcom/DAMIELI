import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { checkWorkerSecret } from './worker-auth'

const SECRET = 'test-worker-secret-32chars-long-xx'
const origEnv = process.env.WORKER_SECRET

function fakeReq(header?: string) {
  return {
    headers: { get: (k: string) => (k === 'x-worker-secret' ? header ?? null : null) },
  } as unknown as import('next/server').NextRequest
}

describe('checkWorkerSecret', () => {
  beforeEach(() => { process.env.WORKER_SECRET = SECRET })
  afterAll(() => { process.env.WORKER_SECRET = origEnv })

  it('accepts the exact secret', () => {
    expect(checkWorkerSecret(fakeReq(SECRET))).toBe(true)
  })
  it('rejects a wrong secret', () => {
    expect(checkWorkerSecret(fakeReq('wrong-secret-also-32chars-long-x'))).toBe(false)
  })
  it('rejects a missing header', () => {
    expect(checkWorkerSecret(fakeReq())).toBe(false)
  })
  it('fails CLOSED when the env secret is missing or too short', () => {
    process.env.WORKER_SECRET = ''
    expect(checkWorkerSecret(fakeReq(''))).toBe(false)
    process.env.WORKER_SECRET = 'short'
    expect(checkWorkerSecret(fakeReq('short'))).toBe(false)
  })
})
