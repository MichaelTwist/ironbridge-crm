import { DocumentListPage } from '../DocumentListPage';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'Invoices · IronBridge CRM' };

export default async function InvoicesPage({ searchParams }: Props) {
  return <DocumentListPage kind="invoice" params={await searchParams} />;
}
