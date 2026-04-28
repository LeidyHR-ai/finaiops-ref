import { NextResponse } from 'next/server';
import { isFakeMode } from '@/lib/data/source';

export const runtime = 'nodejs';

interface CheckMap {
  fabric: 'ok' | 'down' | 'skipped';
  postgres: 'ok' | 'down' | 'skipped';
  anthropic: 'ok' | 'skipped';
  key_vault: 'ok' | 'skipped';
}

async function checkFabric(): Promise<CheckMap['fabric']> {
  if (isFakeMode()) return 'skipped';
  try {
    const { fabricQuery } = await import('@/lib/fabric/pool');
    await fabricQuery('SELECT 1 AS x');
    return 'ok';
  } catch {
    return 'down';
  }
}

async function checkPostgres(): Promise<CheckMap['postgres']> {
  try {
    const { getDb } = await import('@/lib/postgres/client');
    const db = await getDb();
    await db.execute('SELECT 1 AS one');
    return 'ok';
  } catch {
    return 'down';
  }
}

export async function GET() {
  const [fabric, postgres] = await Promise.all([checkFabric(), checkPostgres()]);
  const checks: CheckMap = {
    fabric,
    postgres,
    anthropic: process.env.KV_FINAIOPS_URI ? 'ok' : 'skipped',
    key_vault: process.env.KV_FINAIOPS_URI ? 'ok' : 'skipped',
  };
  const status = Object.values(checks).every((s) => s === 'ok' || s === 'skipped')
    ? 'healthy'
    : 'degraded';
  return NextResponse.json(
    {
      status,
      checks,
      version: process.env.GIT_SHA ?? 'dev',
      uptime_s: Math.round(process.uptime()),
    },
    { status: status === 'healthy' ? 200 : 503 },
  );
}
