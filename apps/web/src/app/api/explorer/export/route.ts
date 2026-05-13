import { NextRequest } from 'next/server';
import { auth } from '@/lib/auth/config';
import { parseExplorerQuery } from '@/lib/explorer/parse';
import { runExplorerQuery, pivotForTable } from '@/server/services/explorer';
import ExcelJS from 'exceljs';

export const runtime = 'nodejs';

function toCsv(rows: Array<Record<string, unknown>>): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]!);
  const escape = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(',')];
  for (const r of rows) lines.push(headers.map((h) => escape(r[h])).join(','));
  return '﻿' + lines.join('\n'); // BOM for Excel
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return new Response('Unauthorized', { status: 401 });

  const url = req.nextUrl;
  const format = url.searchParams.get('format') ?? 'csv';
  const sp: Record<string, string> = {};
  for (const [k, v] of url.searchParams.entries()) sp[k] = v;
  let query;
  try {
    query = parseExplorerQuery(sp);
  } catch (err) {
    return new Response(JSON.stringify({ error: `Bad query params: ${(err as Error).message}` }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  let result;
  try {
    result = await runExplorerQuery(query);
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const tableRows = pivotForTable(result.rows, result.categories);

  if (format === 'csv') {
    return new Response(toCsv(tableRows), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="explorer-${Date.now()}.csv"`,
      },
    });
  }

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Data');
  if (tableRows.length > 0) {
    ws.columns = Object.keys(tableRows[0]!).map((k) => ({ header: k, key: k }));
    ws.addRows(tableRows);
  }
  const meta = wb.addWorksheet('Query');
  meta.addRows([
    ['from', query.from.toISOString()],
    ['to', query.to.toISOString()],
    ['granularity', query.granularity],
    ['metric', query.metric],
    ['groupBy', query.groupBy ?? ''],
    ['tableUsed', result.tableUsed],
    ['filters', JSON.stringify(query.filters)],
    ['generatedAt', new Date().toISOString()],
    ['user', session.user.email ?? ''],
  ]);
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="explorer-${Date.now()}.xlsx"`,
    },
  });
}
