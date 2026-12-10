import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid } from '@/lib/data/db';
import { DiaryForm } from '../DiaryForm';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'Add to diary · IronBridge CRM' };

export default async function NewDiaryEntryPage({ searchParams }: Props) {
  const session = await requireSession('/diary/new');
  if (!session.canWrite) redirect('/diary');
  const p = await searchParams;
  const pick = (k: string) => (isUuid(p[k]) ? (p[k] as string) : null);
  const time =
    typeof p.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(p.time) ? p.time : '09:00';
  const date =
    typeof p.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.date)
      ? `${p.date}T${time}`
      : undefined;
  return (
    <>
      <PageHeader title="Add to diary" />
      <DiaryForm
        links={{
          organisation_id: pick('organisation_id'),
          contact_id: pick('contact_id'),
          engagement_id: pick('engagement_id'),
        }}
        {...(date ? { start: date } : {})}
      />
    </>
  );
}
