import { DocumentListPage } from '../DocumentListPage';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'Quotes · IronBridge CRM' };

export default async function QuotesPage({ searchParams }: Props) {
  return <DocumentListPage kind="quote" params={await searchParams} />;
}
