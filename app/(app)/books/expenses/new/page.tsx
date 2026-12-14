import Link from 'next/link';
import { redirect } from 'next/navigation';
import { linkClass, PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { ExpenseForm } from '../ExpenseForm';

export const metadata = { title: 'New expense · IronBridge CRM' };

export default async function NewExpensePage() {
  const session = await requireSession('/books/expenses/new');
  if (!session.canWrite) redirect('/books/expenses');
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href="/books/expenses">
          Expenses
        </Link>
      </nav>
      <PageHeader title="New expense" />
      <ExpenseForm />
    </>
  );
}
