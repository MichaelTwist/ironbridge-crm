import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AssistantAnswer } from '@/components/AssistantAnswer';
import { RivetAvatar } from '@/components/RivetAvatar';
import { ButtonLink, Empty, linkClass, PageHeader, Panel } from '@/components/ui';
import type { EmailDraft, ProposalKind, ProposalStatus } from '@/lib/assistant/proposals';
import { assistantConfigured, CONVERSATION_LIMIT, DAILY_LIMIT } from '@/lib/assistant/run';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';
import { formatDate, formatTime } from '@/lib/time';
import { AskForm } from './AskForm';
import { Proposals, type ProposalView } from './Proposals';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'Ask Rivet · IronBridge CRM' };

const EXAMPLES = [
  "What's in my diary on Monday?",
  "What's behind plan this week?",
  'Summarise where we are with Ashcombe Precision Castings.',
  "Who haven't I been in touch with for a month?",
  'Which website enquiries still need a reply?',
];
const WRITER_EXAMPLES = [
  'Clear my diary on Friday and draft emails to the people I was meeting.',
  'Move my next meeting with Ashcombe to the same time next week.',
];

const TOOL_NAMES: Record<string, string> = {
  search_crm: 'Searched the CRM',
  get_record: 'Read a record',
  list_engagements: 'Listed engagements',
  list_diary: 'Read the diary',
  list_enquiries: 'Listed enquiries',
  last_contact: 'Checked when people were last contacted',
  progress_report: "Read this week's progress report",
  propose_diary_move: 'Proposed moving a diary entry',
  propose_diary_cancel: 'Proposed cancelling a diary entry',
  draft_email: 'Drafted an email',
};

const KIND_ORDER: Record<ProposalKind, number> = { cancel_diary: 0, move_diary: 1, email_draft: 2 };
const DAY = 86_400_000;

type Calls = { calls?: { tool: string; input: string }[]; links?: string[] };

export default async function AskPage({ searchParams }: Props) {
  const session = await requireSession('/ask');
  const params = await searchParams;
  const conversationId = typeof params.c === 'string' && isUuid(params.c) ? params.c : null;
  const questionId = typeof params.id === 'string' && isUuid(params.id) ? params.id : null;
  const prefill = typeof params.q === 'string' ? params.q.slice(0, 2000) : '';
  const supabase = await supabaseServer();

  // An old link to one question: open its conversation, if it has one.
  if (questionId && !conversationId) {
    const q = must(
      await supabase
        .from('assistant_question')
        .select('conversation_id')
        .eq('id', questionId)
        .maybeSingle(),
      'the answer',
    );
    if (q?.conversation_id) redirect(`/ask?c=${q.conversation_id}#q-${questionId}`);
  }

  const [conversations, earlier] = await Promise.all([
    supabase
      .from('assistant_conversation')
      .select('id, title, created_at')
      .eq('created_by', session.userId)
      .order('created_at', { ascending: false })
      .limit(15),
    supabase
      .from('assistant_question')
      .select('id, question, created_at')
      .eq('created_by', session.userId)
      .is('conversation_id', null)
      .neq('outcome', 'limit')
      .order('created_at', { ascending: false })
      .limit(10),
  ]);
  const recent = must(conversations, 'your conversations');
  const older = must(earlier, 'your questions');

  const conversation = conversationId
    ? must(
        await supabase
          .from('assistant_conversation')
          .select('id, title, created_by')
          .eq('id', conversationId)
          .maybeSingle(),
        'the conversation',
      )
    : null;

  const turnQuery = supabase
    .from('assistant_question')
    .select('id, question, answer, outcome, tools, model, created_at')
    .order('created_at');
  const turns = conversation
    ? must(await turnQuery.eq('conversation_id', conversation.id), 'the conversation')
    : questionId
      ? must(await turnQuery.eq('id', questionId), 'the answer')
      : [];
  const actions = conversation
    ? must(
        await supabase
          .from('assistant_action')
          .select(
            'id, question_id, kind, status, summary, reason, diary_entry_id, contact_id, email, created_at',
          )
          .eq('conversation_id', conversation.id),
        'the proposals',
      )
    : [];
  const mine = !conversation || conversation.created_by === session.userId;
  const canDecide = mine && session.canWrite;
  const now = Date.now();

  // Links from earlier answers stay valid later in the conversation.
  const links: string[] = [];
  const shown = turns.map((t) => {
    links.push(...(((t.tools ?? {}) as Calls).links ?? []));
    const items: ProposalView[] = actions
      .filter((a) => a.question_id === t.id)
      .sort(
        (a, b) =>
          KIND_ORDER[a.kind as ProposalKind] - KIND_ORDER[b.kind as ProposalKind] ||
          a.summary.localeCompare(b.summary),
      )
      .map((a) => ({
        id: a.id,
        kind: a.kind as ProposalKind,
        status: a.status as ProposalStatus,
        summary: a.summary,
        reason: a.reason,
        diaryLink: a.diary_entry_id ? `/diary/${a.diary_entry_id}` : null,
        contactLink: a.contact_id ? `/contacts/${a.contact_id}` : null,
        email: (a.email as EmailDraft | null) ?? null,
        expired: now - Date.parse(a.created_at) > DAY,
      }));
    return { ...t, links: [...links], items };
  });
  const full = turns.length >= CONVERSATION_LIMIT;
  const examples = session.canWrite ? [...WRITER_EXAMPLES, ...EXAMPLES] : EXAMPLES;

  return (
    <>
      <PageHeader
        title="Ask Rivet"
        icon={<RivetAvatar size={40} />}
        eyebrow={
          session.canWrite
            ? 'Rivet is your CRM assistant: ask about clients, projects and your diary, or ask it to move things. You confirm every change.'
            : 'Questions about your clients, projects and diary, answered from the CRM'
        }
        actions={
          (conversation || questionId) && (
            <ButtonLink href="/ask" quiet>
              New conversation
            </ButtonLink>
          )
        }
      />
      {!assistantConfigured() ? (
        <Panel>
          <p>
            The assistant isn&apos;t switched on yet. It needs an Anthropic API key in the
            CRM&apos;s settings on Vercel.
          </p>
        </Panel>
      ) : (
        <div className="space-y-6">
          {params.problem === 'proposals' && (
            <p role="alert" className="rounded-tile bg-iron-soft px-3 py-2 text-sm text-iron">
              The answer was saved, but the changes it suggested couldn&apos;t be. Nothing has
              changed. Ask again to get them.
            </p>
          )}

          {shown.length > 0 && (
            <ol className="space-y-4" aria-label="Conversation">
              {shown.map((t) => (
                <li key={t.id} id={`q-${t.id}`} className="scroll-mt-24 space-y-3">
                  <div className="ml-auto max-w-[85%] rounded-panel bg-network-soft px-4 py-3">
                    <p className="sr-only">You asked:</p>
                    <p className="whitespace-pre-wrap">{t.question}</p>
                  </div>
                  <Panel>
                    <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-charcoal">
                      <RivetAvatar size={28} />
                      Rivet
                    </p>
                    {t.answer ? (
                      <AssistantAnswer answer={t.answer} links={t.links} />
                    ) : (
                      <p className="text-muted">
                        {t.outcome === 'limit' ? 'Daily limit reached.' : 'No answer was given.'}
                      </p>
                    )}
                    <Proposals questionId={t.id} items={t.items} canDecide={canDecide} />
                    {(((t.tools ?? {}) as Calls).calls?.length ?? 0) > 0 && (
                      <details className="mt-4 text-sm text-muted">
                        <summary className="cursor-pointer">How it found this</summary>
                        <ul className="mt-2 list-disc pl-5">
                          {((t.tools ?? {}) as Calls).calls!.map((c, i) => (
                            <li key={i}>
                              {TOOL_NAMES[c.tool] ?? c.tool}{' '}
                              <code className="text-xs">{c.input}</code>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                    <p className="mt-4 text-xs text-muted">
                      Answered by AI ({t.model}) from the records you can see, on{' '}
                      {formatDate(t.created_at)} at {formatTime(t.created_at)}. It changes nothing
                      unless you confirm; check anything important on the record itself.
                    </p>
                  </Panel>
                </li>
              ))}
            </ol>
          )}

          {mine && (
            <Panel>
              {full ? (
                <p className="text-sm">
                  This conversation has reached {CONVERSATION_LIMIT} questions.{' '}
                  <Link className={linkClass} href="/ask">
                    Start a new one
                  </Link>
                  .
                </p>
              ) : (
                <AskForm key={turns.length} initial={prefill} conversation={conversation?.id} />
              )}
              {shown.length === 0 && (
                <>
                  <p className="mt-4 text-sm text-muted">Try:</p>
                  <ul className="mt-1 flex flex-wrap gap-2 text-sm">
                    {examples.map((q) => (
                      <li key={q}>
                        <Link
                          href={`/ask?q=${encodeURIComponent(q)}`}
                          className="inline-flex min-h-11 items-center rounded-full border border-line bg-paper px-3 hover:border-muted"
                        >
                          {q}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Panel>
          )}

          <Panel title="Your conversations">
            {recent.length === 0 && older.length === 0 ? (
              <Empty>Nothing asked yet.</Empty>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {recent.map((r) => (
                  <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <Link className={linkClass} href={`/ask?c=${r.id}`}>
                      {r.title}
                    </Link>
                    <span className="text-muted">
                      {formatDate(r.created_at)} {formatTime(r.created_at)}
                    </span>
                  </li>
                ))}
                {older.map((r) => (
                  <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <Link className={linkClass} href={`/ask?id=${r.id}`}>
                      {r.question}
                    </Link>
                    <span className="text-muted">
                      {formatDate(r.created_at)} {formatTime(r.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-muted">
              Up to {DAILY_LIMIT} questions a day each, and {CONVERSATION_LIMIT} in one
              conversation. Questions, answers and every change you confirm or dismiss are kept as a
              record of how the AI is used.
            </p>
          </Panel>
        </div>
      )}
    </>
  );
}
