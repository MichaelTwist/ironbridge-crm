'use server';

import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/auth/session';
import {
  askAssistant,
  ASSISTANT_MODEL,
  assistantConfigured,
  DAILY_LIMIT,
} from '@/lib/assistant/run';
import { askSchema, type FormState } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { londonToUtc, londonDate } from '@/lib/time';

/** Asks the assistant, keeps the question and answer (ISO 42001 record), then shows the answer. */
export async function ask(_state: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession('/ask');
  const parsed = askSchema.safeParse({ question: formData.get('question') });
  if (!parsed.success) {
    return {
      error: 'Type a question first.',
      fieldErrors: { question: parsed.error.issues[0]?.message ?? 'Type a question' },
      values: { question: String(formData.get('question') ?? '') },
    };
  }
  if (!assistantConfigured()) return { error: "The assistant isn't switched on yet." };
  const { question } = parsed.data;
  const supabase = await supabaseServer();

  // A daily cap per person keeps the cost predictable.
  const since = londonToUtc(londonDate(new Date().toISOString()))!;
  const { count } = await supabase
    .from('assistant_question')
    .select('id', { count: 'exact', head: true })
    .eq('created_by', session.userId)
    .gte('created_at', since);
  if ((count ?? 0) >= DAILY_LIMIT) {
    await supabase.from('assistant_question').insert({
      tenant_id: session.tenantId,
      question,
      outcome: 'limit',
      created_by: session.userId,
    });
    return {
      error: `You've asked ${DAILY_LIMIT} questions today, which is the daily limit. It resets at midnight.`,
      values: { question },
    };
  }

  const result = await askAssistant(session, question);
  const { data, error } = await supabase
    .from('assistant_question')
    .insert({
      tenant_id: session.tenantId,
      question,
      answer: result.answer || null,
      outcome: result.outcome,
      tools: { calls: result.tools, links: result.seen },
      model: ASSISTANT_MODEL,
      input_tokens: result.inputTokens,
      output_tokens: result.outputTokens,
      duration_ms: result.durationMs,
      created_by: session.userId,
    })
    .select('id')
    .single();
  if (error || !data) {
    console.error(`[ask] could not record the question: ${error?.code}`);
    return { error: "The answer couldn't be saved. Try again in a moment.", values: { question } };
  }
  redirect(`/ask?id=${data.id}`);
}
