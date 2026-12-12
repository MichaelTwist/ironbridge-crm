import 'server-only';
import { must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';
import { londonDate } from '@/lib/time';
import {
  buildWeeklyReport,
  ENGAGEMENT_SELECT,
  LINK_SELECT,
  reportInputs,
  TASK_SELECT,
  type EngagementRow,
  type LinkRow,
  type TaskRow,
  type WeeklyReport,
} from '@/lib/weekly-report';

/** This week's report, worked out now as the signed-in user (the same code as Monday's email). */
export async function previewWeeklyReport(): Promise<WeeklyReport> {
  const supabase = await supabaseServer();
  const [engs, tasks, links, days] = await Promise.all([
    supabase
      .from('engagement')
      .select(ENGAGEMENT_SELECT)
      .eq('status', 'active')
      .is('archived_at', null),
    supabase.from('programme_task').select(TASK_SELECT),
    supabase.from('programme_link').select(LINK_SELECT),
    supabase.from('non_working_day').select('day'),
  ]);
  return buildWeeklyReport(
    londonDate(new Date().toISOString()),
    reportInputs(
      must(engs, 'engagements') as unknown as EngagementRow[],
      must(tasks, 'programme') as TaskRow[],
      must(links, 'programme links') as LinkRow[],
    ),
    must(days, 'non-working days').map((d) => d.day),
  );
}
