'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireSession, requireWriter } from '@/lib/auth/session';
import type { ProposalKind, ProposalStatus } from '@/lib/assistant/proposals';
import {
  askAssistant,
  ASSISTANT_MODEL,
  assistantConfigured,
  CONVERSATION_LIMIT,
  DAILY_LIMIT,
  type Turn,
} from '@/lib/assistant/run';
import { isUuid } from '@/lib/data/db';
import { askSchema, type FormState } from '@/lib/schemas';
import { supabaseServer } from '@/lib/supabase/server';
import { londonToUtc, londonDate } from '@/lib/time';

type Calls = { links?: string[] };

/**
 * Asks the assistant, as a new conversation or the next question in one. Keeps the question,
 * answer and any proposals (ISO 42001 record), then shows the conversation.
 */
export async function ask(_state: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession('/ask');
  const parsed = askSchema.safeParse({
    question: formData.get('question'),
    conversation: formData.get('conversation'),
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      error:
        issue?.path[0] === 'conversation'
          ? 'That conversation no longer exists.'
          : 'Type a question first.',
      fieldErrors: { question: issue?.message ?? 'Type a question' },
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

  // The conversation so far: earlier questions, answers and what happened to their proposals.
  let conversationId = parsed.data.conversation;
  const history: Turn[] = [];
  const priorLinks: string[] = [];
  if (conversationId) {
    const [conv, turns, acts] = await Promise.all([
      supabase
        .from('assistant_conversation')
        .select('id')
        .eq('id', conversationId)
        .eq('created_by', session.userId)
        .maybeSingle(),
      supabase
        .from('assistant_question')
        .select('id, question, answer, outcome, tools')
        .eq('conversation_id', conversationId)
        .order('created_at'),
      supabase
        .from('assistant_action')
        .select('question_id, kind, summary, status')
        .eq('conversation_id', conversationId)
        .order('created_at'),
    ]);
    if (!conv.data || turns.error || acts.error) {
      return { error: 'That conversation no longer exists.', values: { question } };
    }
    if (turns.data.length >= CONVERSATION_LIMIT) {
      return {
        error: `This conversation has reached ${CONVERSATION_LIMIT} questions. Start a new one.`,
        values: { question },
      };
    }
    for (const t of turns.data) {
      if (t.outcome === 'limit') continue;
      history.push({
        question: t.question,
        answer: t.answer,
        actions: acts.data
          .filter((a) => a.question_id === t.id)
          .map((a) => ({
            kind: a.kind as ProposalKind,
            summary: a.summary,
            status: a.status as ProposalStatus,
          })),
      });
      priorLinks.push(...((t.tools as Calls).links ?? []));
    }
  } else {
    const { data, error } = await supabase
      .from('assistant_conversation')
      .insert({ tenant_id: session.tenantId, title: question.slice(0, 120) })
      .select('id')
      .single();
    if (error || !data) {
      console.error(`[ask] could not start a conversation: ${error?.code}`);
      return {
        error: "The question couldn't be saved. Try again in a moment.",
        values: { question },
      };
    }
    conversationId = data.id;
  }

  const result = await askAssistant(session, question, history, priorLinks);
  const { data, error } = await supabase
    .from('assistant_question')
    .insert({
      tenant_id: session.tenantId,
      conversation_id: conversationId,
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

  if (result.proposals.length > 0) {
    const { error: actionError } = await supabase.from('assistant_action').insert(
      result.proposals.map((p) => ({
        tenant_id: session.tenantId,
        conversation_id: conversationId!,
        question_id: data.id,
        kind: p.kind,
        status: p.kind === 'email_draft' ? 'drafted' : 'proposed',
        summary: p.summary,
        reason: p.reason,
        diary_entry_id: p.diary_entry_id,
        contact_id: p.contact_id,
        before: p.before,
        after: p.after,
        email: p.email,
        created_by: session.userId,
      })),
    );
    if (actionError) {
      console.error(`[ask] could not record the proposals: ${actionError.code}`);
      redirect(`/ask?c=${conversationId}&problem=proposals#q-${data.id}`);
    }
  }
  redirect(`/ask?c=${conversationId}#q-${data.id}`);
}

/** Plain words for the database's refusals when confirming. */
function confirmError(message: string | undefined): string {
  if (!message) return "That couldn't be done just now. Try again in a moment.";
  // Our own messages from public.assistant_apply are written for people; anything else isn't.
  if (/^(That|a proposal|this proposal)/i.test(message)) return message;
  return "That couldn't be done. You may not be allowed to change that entry.";
}

/** Confirm one proposal: the diary change happens now, as you, and is audited. */
export async function confirmAction(_state: FormState, formData: FormData): Promise<FormState> {
  await requireWriter();
  const id = formData.get('id');
  if (!isUuid(id)) return { error: 'That proposal no longer exists.' };
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc('assistant_apply', { p_action: id });
  if (error) return { error: confirmError(error.message) };
  revalidatePath('/ask');
  revalidatePath('/diary');
  revalidatePath('/home');
  return null;
}

/** Dismiss one proposal: nothing changes, and the decision is kept. */
export async function dismissAction(_state: FormState, formData: FormData): Promise<FormState> {
  await requireWriter();
  const id = formData.get('id');
  if (!isUuid(id)) return { error: 'That proposal no longer exists.' };
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from('assistant_action')
    .update({ status: 'dismissed' })
    .eq('id', id)
    .eq('status', 'proposed');
  if (error) return { error: "That couldn't be dismissed just now." };
  revalidatePath('/ask');
  return null;
}

/** Confirm every proposal still waiting under one answer, in the order they were made. */
export async function confirmAll(_state: FormState, formData: FormData): Promise<FormState> {
  await requireWriter();
  const questionId = formData.get('question');
  if (!isUuid(questionId)) return { error: 'That answer no longer exists.' };
  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from('assistant_action')
    .select('id, summary')
    .eq('question_id', questionId)
    .eq('status', 'proposed')
    .order('created_at');
  if (error) return { error: "Those couldn't be confirmed just now." };
  const failed: string[] = [];
  for (const a of data) {
    const r = await supabase.rpc('assistant_apply', { p_action: a.id });
    if (r.error) failed.push(`${a.summary}: ${confirmError(r.error.message)}`);
  }
  revalidatePath('/ask');
  revalidatePath('/diary');
  revalidatePath('/home');
  if (failed.length) {
    return {
      error: `${data.length - failed.length} of ${data.length} done. Not done: ${failed.join(' ')}`,
    };
  }
  return null;
}
