import { NextResponse } from 'next/server';
import { getAccess, canRead, db } from '@/lib/maps-server';
import { loadMap } from '@/lib/data/maps';
import { fileSlug, toBpmn } from '@/lib/maps';

/** The map as a BPMN 2.0 file (REQ-124), read through the person's own access. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await getAccess();
  if (!canRead(a, 'delivery')) return new NextResponse('Not found', { status: 404 });
  const { id } = await params;
  const m = await loadMap(await db(), id);
  if (!m) return new NextResponse('Not found', { status: 404 });
  const body = toBpmn(`${m.process.company}: ${m.map.title}`, m.lanes, m.steps);
  return new NextResponse(body, {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'content-disposition': `attachment; filename="${fileSlug(m.map.title)}.bpmn"`,
      'cache-control': 'no-store',
    },
  });
}
