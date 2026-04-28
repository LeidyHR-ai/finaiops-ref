import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { listKnownSubAccounts } from '@/lib/fabric/sub-account-map';

export const runtime = 'nodejs';

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return new Response('Unauthorized', { status: 401 });
  }
  return NextResponse.json(listKnownSubAccounts());
}
