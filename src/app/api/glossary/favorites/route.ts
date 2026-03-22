import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get('sessionId')
  if (!sessionId) return NextResponse.json({ error: 'sessionId required' }, { status: 400 })

  const records = await prisma.glossaryProgress.findMany({
    where: { sessionId, learned: true },
    select: { termId: true },
  })
  return NextResponse.json(records.map((r) => r.termId))
}

export async function POST(req: NextRequest) {
  const { sessionId, termId } = await req.json()
  if (!sessionId || !termId) return NextResponse.json({ error: 'sessionId and termId required' }, { status: 400 })

  await prisma.glossaryProgress.upsert({
    where: { sessionId_termId: { sessionId, termId } } as any,
    update: { learned: true },
    create: { sessionId, termId, learned: true },
  })
  return NextResponse.json({ ok: true })
}

export async function DELETE(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get('sessionId')
  const termId    = req.nextUrl.searchParams.get('termId')
  if (!sessionId || !termId) return NextResponse.json({ error: 'sessionId and termId required' }, { status: 400 })

  await prisma.glossaryProgress.updateMany({
    where: { sessionId, termId },
    data: { learned: false },
  })
  return NextResponse.json({ ok: true })
}
