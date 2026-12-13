import 'server-only';
import { must } from '@/lib/data/db';
import { ProgrammeError, schedule, weightedPercent, type Schedule } from '@/lib/programme';
import { supabaseServer } from '@/lib/supabase/server';
import { londonDate } from '@/lib/time';

export type ProgrammeTaskRow = {
  id: string;
  name: string;
  duration_days: number;
  start_no_earlier_than: string | null;
  percent_complete: number;
  owner_id: string | null;
  stage_id: string | null;
  gate_item_id: string | null;
  credits: number;
  sort_order: number;
  notes: string | null;
};
export type ProgrammeLinkRow = {
  id: string;
  predecessor_id: string;
  successor_id: string;
  lag_days: number;
};

export type Programme = {
  start: string;
  tasks: ProgrammeTaskRow[];
  links: ProgrammeLinkRow[];
  nonWorking: string[];
  schedule: Schedule | null;
  error: string | null;
  /** Progress weighted by duration (milestones count as one day). */
  percent: number;
};

/** An engagement's programme, scheduled by lib/programme.ts. */
export async function loadProgramme(
  engagementId: string,
  startDate: string | null,
): Promise<Programme> {
  const supabase = await supabaseServer();
  const [tasks, links, days] = await Promise.all([
    supabase
      .from('programme_task')
      .select(
        'id, name, duration_days, start_no_earlier_than, percent_complete, owner_id, stage_id, gate_item_id, credits, sort_order, notes',
      )
      .eq('engagement_id', engagementId)
      .order('sort_order')
      .order('created_at'),
    supabase
      .from('programme_link')
      .select('id, predecessor_id, successor_id, lag_days')
      .eq('engagement_id', engagementId),
    supabase.from('non_working_day').select('day'),
  ]);
  const taskRows = (
    must(tasks, 'programme') as (Omit<ProgrammeTaskRow, 'credits'> & { credits: number | string })[]
  ).map((t) => ({ ...t, credits: Number(t.credits) }));
  const linkRows = must(links, 'programme links') as ProgrammeLinkRow[];
  const nonWorking = must(days, 'non-working days').map((d) => d.day);
  const start = startDate ?? londonDate(new Date().toISOString());
  let sched: Schedule | null = null;
  let error: string | null = null;
  try {
    sched = schedule(
      start,
      taskRows.map((t) => ({
        id: t.id,
        durationDays: t.duration_days,
        startNoEarlierThan: t.start_no_earlier_than,
      })),
      linkRows.map((l) => ({ pred: l.predecessor_id, succ: l.successor_id, lagDays: l.lag_days })),
      nonWorking,
    );
  } catch (e) {
    if (!(e instanceof ProgrammeError)) throw e;
    error = e.message;
  }
  return {
    start,
    tasks: taskRows,
    links: linkRows,
    nonWorking,
    schedule: sched,
    error,
    percent: weightedPercent(
      taskRows.map((t) => ({ durationDays: t.duration_days, percent: t.percent_complete })),
    ),
  };
}
