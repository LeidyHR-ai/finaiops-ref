import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { listDimensionValues } from '@/server/services/explorer-dimensions';

export const runtime = 'nodejs';

interface FilterEntry {
  column: string;
  values: string[];
}

function parseFilters(raw: string | null): FilterEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (f): f is FilterEntry =>
        f &&
        typeof f === 'object' &&
        typeof (f as FilterEntry).column === 'string' &&
        Array.isArray((f as FilterEntry).values) &&
        (f as FilterEntry).values.every((v) => typeof v === 'string'),
    );
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ column: string }> }) {
  const session = await auth();
  if (!session?.user) return new Response('Unauthorized', { status: 401 });
  const { column } = await params;
  const q = req.nextUrl.searchParams.get('q') ?? '';
  const filters = parseFilters(req.nextUrl.searchParams.get('filters'));
  try {
    const values = await listDimensionValues(column, q, filters);
    return NextResponse.json({ values });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
