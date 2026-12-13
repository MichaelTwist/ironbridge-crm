import { NextResponse, type NextRequest } from 'next/server';
import { currentSession } from '@/lib/auth/session';
import { exportFiles } from '@/lib/data/books-export';
import { isUuid } from '@/lib/data/db';

/**
 * Downloads one file of an export batch: ?file=invoices or ?file=expenses. Read-only, so it can be
 * downloaded again; the batch itself was recorded when it was created.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ batch: string }> },
) {
  const session = await currentSession();
  if (!session || session.role !== 'admin') return new NextResponse('Not allowed', { status: 403 });
  const { batch } = await params;
  if (!isUuid(batch)) return new NextResponse('Not found', { status: 404 });
  const file = request.nextUrl.searchParams.get('file') === 'expenses' ? 'expenses' : 'invoices';
  const files = await exportFiles(batch);
  if (!files) return new NextResponse('Not found', { status: 404 });
  const day = files.createdAt.slice(0, 10);
  const name = `ironbridge-${files.system}-${file === 'invoices' ? 'invoices' : 'bills'}-${day}.csv`;
  return new NextResponse(file === 'invoices' ? files.invoicesCsv : files.expensesCsv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'no-store',
    },
  });
}
