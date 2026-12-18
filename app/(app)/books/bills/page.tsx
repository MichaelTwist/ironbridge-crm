import { DocumentListPage } from '../DocumentListPage';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'Bills to pay · IronBridge HQ' };

/** Supplier bills, opening on the approved ones still to pay, soonest due first. */
export default async function BillsPage({ searchParams }: Props) {
  return <DocumentListPage kind="bill" params={await searchParams} defaultStatus="approved" />;
}
