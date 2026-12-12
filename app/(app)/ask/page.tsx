import Link from 'next/link';
import { AssistantAnswer } from '@/components/AssistantAnswer';
import { Empty, linkClass, PageHeader, Panel } from '@/components/ui';
import { assistantConfigured, DAILY_LIMIT } from '@/lib/assistant/run';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';
import { formatDate, formatTime } from '@/lib/time';
import { AskForm } from './AskForm';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata = { title: 'Ask · IronBridge CRM' };

const EXAMPLES = [
  "What's behind plan this week?",
  "What's in my diary next week?",
  'Summarise where we are with Ashcombe Precision Castings.',
  "Who haven't I been in touch with for a month?",
  'Which website enquiries still need a reply?',
];

const TOOL_NAMES: Record<string, string> = {
  search_crm: 'Searched the CRM',
  get_record: 'Read a record',
  list_engagements: 'Listed engagements',
  list_diary: 'Read the diary',
  list_enquiries: 'Listed enquiries',
  last_contact: 'Checked when people were last contacted',
  progress_report: "Read this week's progress report",
};

type Calls = { calls?: { tool: string; input: string }[]; links?: string[] };

export default async function AskPage({ searchParams }: Props) {
  const session = await requireSession('/ask');
  const params = await searchParams;
  const id = typeof params.id === 'string' && isUuid(params.id) ? params.id : null;
  const prefill = typeof params.q === 'string' ? params.q.slice(0, 2000) : '';
  const supabase = await supabaseServer();
  const recent = must(
    await supabase
      .from('assistant_question')
      .select('id, question, outcome, created_at')
      .eq('created_by', session.userId)
      .order('created_at', { ascending: false })
      .limit(15),
    'recent questions',
  );
  const shown = id
    ? must(
        await supabase
          .from('assistant_question')
          .select('id, question, answer, outcome, tools, model, duration_ms, created_at')
          .eq('id', id)
          .maybeSingle(),
        'the answer',
      )
    : null;
  const calls = (shown?.tools ?? {}) as Calls;

  return (
    <>
      <PageHeader
        title="Ask"
        eyebrow="Questions about your clients, projects and diary, answered from the CRM"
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
          <Panel>
            <AskForm initial={prefill} />
            <p className="mt-4 text-sm text-muted">Try:</p>
            <ul className="mt-1 flex flex-wrap gap-2 text-sm">
              {EXAMPLES.map((q) => (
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
          </Panel>

          {shown && (
            <Panel title={shown.question}>
              {shown.answer ? (
                <AssistantAnswer answer={shown.answer} links={calls.links ?? []} />
              ) : (
                <p className="text-muted">No answer was given.</p>
              )}
              {(calls.calls?.length ?? 0) > 0 && (
                <details className="mt-4 text-sm text-muted">
                  <summary className="cursor-pointer">How it found this</summary>
                  <ul className="mt-2 list-disc pl-5">
                    {calls.calls!.map((c, i) => (
                      <li key={i}>
                        {TOOL_NAMES[c.tool] ?? c.tool} <code className="text-xs">{c.input}</code>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <p className="mt-4 text-xs text-muted">
                Answered by AI ({shown.model}) from the records you can see, on{' '}
                {formatDate(shown.created_at)} at {formatTime(shown.created_at)}. It only reads;
                check anything important on the record itself.
              </p>
            </Panel>
          )}

          <Panel title="Your recent questions">
            {recent.length === 0 ? (
              <Empty>Nothing asked yet.</Empty>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {recent.map((r) => (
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
              Up to {DAILY_LIMIT} questions a day each. Questions and answers are kept as a record
              of how the AI is used.
            </p>
          </Panel>
        </div>
      )}
    </>
  );
}
