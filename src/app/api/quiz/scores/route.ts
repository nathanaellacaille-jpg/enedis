import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get('sessionId')
  if (!sessionId) return NextResponse.json({ error: 'sessionId required' }, { status: 400 })

  const scores = await prisma.quizScore.findMany({
    where: { sessionId },
    orderBy: { createdAt: 'desc' },
    take: 10,
  })
  return NextResponse.json(scores)
}

export async function POST(req: NextRequest) {
  const body = await req.json()
  const { sessionId, score, total, category, timeTaken } = body
  if (!sessionId) return NextResponse.json({ error: 'sessionId required' }, { status: 400 })

  const record = await prisma.quizScore.create({
    data: { sessionId, score, total, category: category ?? 'all', timeTaken: timeTaken ?? 0 } as any,
  })
  return NextResponse.json(record, { status: 201 })
}
