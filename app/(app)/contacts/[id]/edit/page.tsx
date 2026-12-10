import { notFound, redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';
import { ContactForm } from '../../ContactForm';

type Props = { params: Promise<{ id: string }> };

export default async function EditContactPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const session = await requireSession(`/contacts/${id}/edit`);
  if (!session.canWrite) redirect(`/contacts/${id}`);
  const supabase = await supabaseServer();
  const contact = must(
    await supabase.from('contact').select('*').eq('id', id).maybeSingle(),
    'contact',
  );
  if (!contact) notFound();
  return (
    <>
      <PageHeader title={`Edit ${contact.first_name} ${contact.last_name}`} />
      <ContactForm contact={contact} />
    </>
  );
}
