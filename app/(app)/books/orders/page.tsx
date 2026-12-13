import { DocumentListPage } from '../DocumentListPage';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'Sales orders · IronBridge CRM' };

export default async function SalesOrdersPage({ searchParams }: Props) {
  return <DocumentListPage kind="order" params={await searchParams} />;
}
