import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get('sessionId')
  if (!sessionId) return NextResponse.json({ error: 'sessionId required' }, { status: 400 })

  const trades = await prisma.savedTrade.findMany({
    where: { sessionId },
    orderBy: { createdAt: 'asc' },
    take: 50,
  })
  return NextResponse.json(trades)
}

export async function POST(req: NextRequest) {
  const body = await req.json()
  const { sessionId, commodity, direction, quantity, entryPrice, stopLoss, takeProfit, notional, pnlAtTarget, riskReward } = body
  if (!sessionId) return NextResponse.json({ error: 'sessionId required' }, { status: 400 })

  const trade = await prisma.savedTrade.create({
    data: { sessionId, commodity, direction, quantity, entryPrice, stopLoss, takeProfit, notional, pnlAtTarget, riskReward },
  })
  return NextResponse.json(trade, { status: 201 })
}

export async function DELETE(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get('sessionId')
  if (!sessionId) return NextResponse.json({ error: 'sessionId required' }, { status: 400 })

  await prisma.savedTrade.deleteMany({ where: { sessionId } })
  return NextResponse.json({ ok: true })
}
