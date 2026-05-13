import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { listDimensionValues } from '@/server/services/explorer-dimensions';

export const runtime = 'nodejs';

export async function GET(req: NextRequest, { params }: { params: Promise<{ column: string }> }) {
  const session = await auth();
  if (!session?.user) return new Response('Unauthorized', { status: 401 });
  const { column } = await params;
  const q = req.nextUrl.searchParams.get('q') ?? '';
  try {
    const values = await listDimensionValues(column, q);
    return NextResponse.json({ values });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
