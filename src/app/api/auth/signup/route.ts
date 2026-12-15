import { NextRequest, NextResponse } from 'next/server'
import { createUser, findUserByEmail } from '@/lib/db'
import { hashPassword, setSessionCookie } from '@/lib/auth'
import { rateLimit } from '@/lib/rate-limit'
import { randomUUID } from 'crypto'

export async function POST(req: NextRequest) {
  const limit = rateLimit(req, { windowMs: 60_000, max: 3 })
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Rate limit exceeded. Try again later.' }, { status: 429, headers: { 'Retry-After': String(limit.retryAfter || 60) } })
  }

  try {
    const { email, password } = await req.json()
    if (!email || !password) return NextResponse.json({ error: 'Email and password required' }, { status: 400 })

    const normalizedEmail = String(email).trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 254) return NextResponse.json({ error: 'Enter a valid email' }, { status: 400 })
    if (String(password).length < 8 || String(password).length > 200) return NextResponse.json({ error: 'Password must be at least 8 characters' }, { status: 400 })
    const existing = await findUserByEmail(normalizedEmail)
    if (existing) return NextResponse.json({ error: 'User already exists' }, { status: 400 })

    const id = randomUUID()
    const passwordHash = hashPassword(password)
    await createUser({ id, email: normalizedEmail, passwordHash, createdAt: new Date().toISOString() })

    const res = NextResponse.json({ success: true, user: { id, email: normalizedEmail } })
    setSessionCookie(res, id)
    return res
  } catch (err: unknown) {
    console.error(err)
    const message = 'Something went wrong — please try again.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
