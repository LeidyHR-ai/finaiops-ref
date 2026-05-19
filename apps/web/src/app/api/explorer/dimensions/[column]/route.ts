import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { listDimensionValues } from '@/server/services/explorer-dimensions';
import { safeFilters } from '@/lib/explorer/parse';

export const runtime = 'nodejs';

// Mismo cap que safeFilters sobre el `q` (búsqueda libre del usuario).
const MAX_Q_LENGTH = 256;

export async function GET(req: NextRequest, { params }: { params: Promise<{ column: string }> }) {
  const session = await auth();
  if (!session?.user) return new Response('Unauthorized', { status: 401 });
  const { column } = await params;
  const qRaw = req.nextUrl.searchParams.get('q') ?? '';
  if (qRaw.length > MAX_Q_LENGTH) {
    return NextResponse.json({ error: 'q demasiado largo' }, { status: 413 });
  }
  // Reusar el mismo validator/caps que parseExplorerQuery (MAX_FILTERS=20,
  // MAX_VALUES_PER_FILTER=200, MAX_VALUE_LENGTH=256, JSON cap 64KB).
  const filters = safeFilters(req.nextUrl.searchParams.get('filters') ?? undefined);
  try {
    const values = await listDimensionValues(column, qRaw, filters);
    return NextResponse.json({ values });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
