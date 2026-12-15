import { NextRequest, NextResponse } from 'next/server'
import { getHistory } from '@/lib/db'
import { getUserIdFromRequest } from '@/lib/auth'

export async function GET(req: NextRequest) {
  try {
    const userId = getUserIdFromRequest(req)
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const rows = await getHistory(userId)
    return NextResponse.json({ success: true, history: rows })
  } catch (err: unknown) {
    console.error(err)
    const message = 'Something went wrong — please try again.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
