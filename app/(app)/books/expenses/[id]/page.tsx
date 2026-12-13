import Link from 'next/link';
import { notFound } from 'next/navigation';
import { dangerButton, linkClass, PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';
import { deleteExpense } from '../actions';
import { ExpenseForm } from '../ExpenseForm';

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: 'Expense · IronBridge CRM' };

export default async function ExpensePage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/books/expenses/${id}`);
  const supabase = await supabaseServer();
  const e = must(await supabase.from('expense').select('*').eq('id', id).maybeSingle(), 'expense');
  if (!e) notFound();
  const expense = { ...e, net: Number(e.net), vat: Number(e.vat) };
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/books/expenses">
          Expenses
        </Link>
      </nav>
      <PageHeader title={`${e.supplier}: ${e.description}`} eyebrow="Expense" />
      {session.canWrite ? (
        <div className="space-y-8">
          <ExpenseForm expense={expense} />
          <form action={deleteExpense}>
            <input type="hidden" name="id" value={id} />
            <button type="submit" className={dangerButton}>
              Delete this expense
            </button>
          </form>
        </div>
      ) : (
        <p className="text-sm text-muted">You can view expenses but not change them.</p>
      )}
    </>
  );
}
