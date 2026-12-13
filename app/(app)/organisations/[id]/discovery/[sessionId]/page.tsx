import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ScoreDial } from '@/components/ScoreDial';
import {
  dangerButton,
  fieldClass,
  linkClass,
  PageHeader,
  Panel,
  primaryButton,
} from '@/components/ui';
import { requireSession } from '@/lib/auth/session';
import { isUuid, must } from '@/lib/data/db';
import { loadFramework } from '@/lib/data/framework';
import { bridgeScore, CATEGORIES, CATEGORY_LABELS, suggestedStart } from '@/lib/discovery';
import { supabaseServer } from '@/lib/supabase/server';
import { formatPlainDate } from '@/lib/time';
import { deleteDiscovery, saveDiscoveryAnswers } from '../actions';

type Props = {
  params: Promise<{ id: string; sessionId: string }>;
  searchParams: Promise<{ saved?: string }>;
};

export const metadata = { title: 'Discovery session · IronBridge CRM' };

const SCORES = [
  [0, 'Nothing in place'],
  [1, 'Started'],
  [2, 'Partly'],
  [3, 'Mostly'],
  [4, 'Fully in place'],
] as const;

export default async function DiscoverySessionPage({ params, searchParams }: Props) {
  const { id, sessionId } = await params;
  if (!isUuid(id) || !isUuid(sessionId)) notFound();
  const { saved } = await searchParams;
  const session = await requireSession(`/organisations/${id}/discovery/${sessionId}`);
  const supabase = await supabaseServer();
  const s = must(
    await supabase
      .from('discovery_session')
      .select(
        'id, held_on, notes, organisation:organisation!discovery_session_tenant_id_organisation_id_fkey(id, name)',
      )
      .eq('id', sessionId)
      .eq('organisation_id', id)
      .maybeSingle(),
    'discovery session',
  );
  if (!s) notFound();
  const [answersRes, questionsRes, f] = await Promise.all([
    supabase
      .from('discovery_answer')
      .select('id, question_id, category, body, score, note')
      .eq('session_id', sessionId),
    supabase.from('discovery_question').select('id, sort_order, guidance'),
    loadFramework(),
  ]);
  const answers = must(answersRes, 'answers');
  const q = new Map(must(questionsRes, 'questions').map((x) => [x.id, x]));
  const order = (a: (typeof answers)[number]) =>
    a.question_id ? (q.get(a.question_id)?.sort_order ?? 99) : 99;
  const score = bridgeScore(answers);
  const start = suggestedStart(score);
  const startStage = start ? f.stages.find((x) => x.position === start.position) : null;
  const canWrite = session.canWrite;

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link className={linkClass} href={`/organisations/${id}`}>
          {s.organisation?.name}
        </Link>{' '}
        /{' '}
        <Link className={linkClass} href={`/organisations/${id}/discovery`}>
          Discovery
        </Link>
      </nav>
      <PageHeader title={`Discovery session, ${formatPlainDate(s.held_on)}`} />
      {saved && (
        <p
          role="status"
          className="mb-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network"
        >
          Saved.
        </p>
      )}
      <div className="mb-6">
        <Panel title="Bridge Score">
          <div className="flex flex-wrap justify-around gap-6">
            <ScoreDial label="Overall" score={score.overall} />
            {CATEGORIES.map((c) => (
              <ScoreDial key={c} label={CATEGORY_LABELS[c]} score={score[c]} />
            ))}
          </div>
          {start && (
            <p className="mt-4 rounded-tile bg-network-soft px-3 py-2 text-sm text-network">
              Suggested starting point:{' '}
              <strong>{startStage ? startStage.name : `stage ${start.position}`}</strong>.{' '}
              {start.reason}
            </p>
          )}
        </Panel>
      </div>
      <form action={saveDiscoveryAnswers} className="space-y-6">
        <input type="hidden" name="organisation_id" value={id} />
        <input type="hidden" name="session_id" value={sessionId} />
        {CATEGORIES.map((c) => {
          const list = answers.filter((a) => a.category === c).sort((a, b) => order(a) - order(b));
          if (!list.length) return null;
          return (
            <Panel key={c} title={CATEGORY_LABELS[c]}>
              <ol className="space-y-5">
                {list.map((a) => {
                  const guidance = a.question_id ? q.get(a.question_id)?.guidance : null;
                  return (
                    <li key={a.id}>
                      <input type="hidden" name="answer_id" value={a.id} />
                      <fieldset>
                        <legend className="font-medium">{a.body}</legend>
                        {guidance && <p className="text-xs text-muted">{guidance}</p>}
                        <div className="mt-2 flex flex-wrap gap-2">
                          {SCORES.map(([v, text]) => (
                            <label
                              key={v}
                              className="flex min-h-9 items-center gap-1 rounded-full border border-line px-3 text-sm has-[:checked]:border-network has-[:checked]:bg-network-soft"
                            >
                              <input
                                type="radio"
                                name={`score_${a.id}`}
                                value={v}
                                defaultChecked={a.score === v}
                                disabled={!canWrite}
                                className="accent-network"
                              />
                              {v} {text}
                            </label>
                          ))}
                          <label className="flex min-h-9 items-center gap-1 rounded-full border border-line px-3 text-sm text-muted has-[:checked]:border-network">
                            <input
                              type="radio"
                              name={`score_${a.id}`}
                              value=""
                              defaultChecked={a.score === null}
                              disabled={!canWrite}
                              className="accent-network"
                            />
                            Not asked
                          </label>
                        </div>
                      </fieldset>
                      <label className="sr-only" htmlFor={`note_${a.id}`}>
                        Note for: {a.body}
                      </label>
                      <input
                        id={`note_${a.id}`}
                        name={`note_${a.id}`}
                        defaultValue={a.note ?? ''}
                        placeholder="Note (optional)"
                        maxLength={1000}
                        disabled={!canWrite}
                        className={fieldClass}
                      />
                    </li>
                  );
                })}
              </ol>
            </Panel>
          );
        })}
        <Panel title="Notes from the session">
          <label className="sr-only" htmlFor="notes">
            Notes
          </label>
          <textarea
            id="notes"
            name="notes"
            rows={5}
            maxLength={5000}
            defaultValue={s.notes ?? ''}
            disabled={!canWrite}
            className={fieldClass}
          />
        </Panel>
        {canWrite && (
          <button type="submit" className={primaryButton}>
            Save answers
          </button>
        )}
      </form>
      {canWrite && (
        <form action={deleteDiscovery} className="mt-10">
          <input type="hidden" name="organisation_id" value={id} />
          <input type="hidden" name="session_id" value={sessionId} />
          <button type="submit" className={dangerButton}>
            Remove this session
          </button>
        </form>
      )}
    </>
  );
}
