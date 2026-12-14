import { DocumentListPage } from '../DocumentListPage';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'Purchase orders · IronBridge HQ' };

export default async function PurchaseOrdersPage({ searchParams }: Props) {
  return <DocumentListPage kind="purchase_order" params={await searchParams} />;
}
