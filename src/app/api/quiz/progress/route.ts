import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get('sessionId')
  if (!sessionId) return NextResponse.json({ error: 'sessionId required' }, { status: 400 })

  const attempts = await prisma.quizAttempt.findMany({
    where: { sessionId },
    orderBy: { answeredAt: 'desc' },
  })
  return NextResponse.json(attempts)
}

export async function POST(req: NextRequest) {
  const body = await req.json()
  const { sessionId, questionId, correct, category } = body
  if (!sessionId) return NextResponse.json({ error: 'sessionId required' }, { status: 400 })

  const record = await prisma.quizAttempt.create({
    data: { sessionId, questionId, correct, category },
  })
  return NextResponse.json(record, { status: 201 })
}
