'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireSession } from '@/lib/auth/session';
import { must } from '@/lib/data/db';
import { CATEGORIES, parseQuestionLines } from '@/lib/discovery';
import { supabaseServer } from '@/lib/supabase/server';

/**
 * Saves the question bank. Questions whose wording is unchanged keep their identity; removed
 * questions are retired (kept for past sessions, not asked again).
 */
export async function saveDiscoveryQuestions(formData: FormData) {
  const session = await requireSession('/settings/discovery');
  if (session.role !== 'admin') redirect('/home');
  const supabase = await supabaseServer();
  const existing = must(
    await supabase.from('discovery_question').select('id, category, body'),
    'questions',
  );
  for (const c of CATEGORIES) {
    const lines = parseQuestionLines(formData.get(c)?.toString() ?? '');
    const kept = new Set<string>();
    for (const [i, q] of lines.entries()) {
      const match = existing.find((e) => e.category === c && e.body === q.body && !kept.has(e.id));
      if (match) {
        kept.add(match.id);
        const { error } = await supabase
          .from('discovery_question')
          .update({ guidance: q.guidance, sort_order: i + 1, active: true })
          .eq('id', match.id);
        if (error) throw new Error(`Could not save the questions (${error.code})`);
      } else {
        const { error } = await supabase.from('discovery_question').insert({
          tenant_id: session.tenantId,
          category: c,
          body: q.body,
          guidance: q.guidance,
          sort_order: i + 1,
        });
        if (error) throw new Error(`Could not save the questions (${error.code})`);
      }
    }
    const retire = existing.filter((e) => e.category === c && !kept.has(e.id)).map((e) => e.id);
    if (retire.length) {
      const { error } = await supabase
        .from('discovery_question')
        .update({ active: false })
        .in('id', retire);
      if (error) throw new Error(`Could not save the questions (${error.code})`);
    }
  }
  revalidatePath('/settings/discovery');
  redirect('/settings/discovery?saved=1');
}
