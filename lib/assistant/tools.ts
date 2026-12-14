import 'server-only';
import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { ilikeTerm, isUuid } from '@/lib/data/db';
import { loadFollowUps } from '@/lib/data/follow-ups';
import { previewWeeklyReport } from '@/lib/data/weekly-report';
import type { supabaseServer } from '@/lib/supabase/server';
import { londonDate, londonToUtc } from '@/lib/time';
import {
  ENGAGEMENT_SELECT,
  LINK_SELECT,
  reportEngagement,
  reportInputs,
  TASK_SELECT,
  type EngagementRow,
  type LinkRow,
  type TaskRow,
} from '@/lib/weekly-report';

/**
 * The assistant's tools. Every one READS, through the signed-in person's own Supabase session,
 * so row-level security limits it to what they can see. None of these writes; the tools that
 * propose changes for a person to confirm are in ./action-tools.ts.
 * Each result is JSON; every record carries a "link" to its page, which is the only way the
 * answer can link to it (lib/assistant/answer.ts).
 */

type Db = Awaited<ReturnType<typeof supabaseServer>>;
export type ToolLog = { tool: string; input: string }[];

const json = (v: unknown) => JSON.stringify(v);
const fail = (what: string, code?: string) => json({ error: `Could not read ${what}`, code });
const summary = (input: unknown) => JSON.stringify(input).slice(0, 80);

const ORG_FK = 'organisation:organisation!contact_tenant_id_organisation_id_fkey(id, name)';
const ENG_ORG_FK = 'organisation:organisation!engagement_tenant_id_organisation_id_fkey(id, name)';

const link = {
  organisation: (id: string) => `/organisations/${id}`,
  contact: (id: string) => `/contacts/${id}`,
  engagement: (id: string) => `/engagements/${id}`,
  enquiry: (id: string) => `/enquiries/${id}`,
  diary: (id: string) => `/diary/${id}`,
  planItem: (engagementId: string, id: string) => `/engagements/${engagementId}/programme/${id}`,
};

type Diary = {
  id: string;
  kind: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  location: string | null;
  done_at: string | null;
};
const diaryOut = (d: Diary) => ({
  title: d.title,
  kind: d.kind,
  starts: d.starts_at,
  ends: d.ends_at,
  all_day: d.all_day,
  location: d.location,
  done: Boolean(d.done_at),
  link: link.diary(d.id),
});
const DIARY_COLS = 'id, kind, title, starts_at, ends_at, all_day, location, done_at';

export function crmTools(db: Db, log: ToolLog) {
  const logged =
    <I>(name: string, fn: (input: I) => Promise<string>) =>
    async (input: I) => {
      log.push({ tool: name, input: summary(input) });
      return fn(input);
    };

  const today = () => londonDate(new Date().toISOString());

  async function programmeStatus(engagementId: string) {
    const [e, tasks, links, days] = await Promise.all([
      db.from('engagement').select(ENGAGEMENT_SELECT).eq('id', engagementId).maybeSingle(),
      db.from('programme_task').select(TASK_SELECT).eq('engagement_id', engagementId),
      db.from('programme_link').select(LINK_SELECT).eq('engagement_id', engagementId),
      db.from('non_working_day').select('day'),
    ]);
    if (!e.data || tasks.error || links.error || days.error) return null;
    const [input] = reportInputs(
      [e.data as unknown as EngagementRow],
      tasks.data as TaskRow[],
      links.data as LinkRow[],
    );
    const r = reportEngagement(
      today(),
      input!,
      days.data.map((d) => d.day),
    );
    const item = (i: { taskId: string; name: string; date: string; percent: number }) => ({
      ...i,
      link: `/engagements/${engagementId}/programme/${i.taskId}`,
    });
    return {
      flag: r.rag,
      reasons: r.reasons,
      percent_complete: r.percent,
      planned_finish: r.plannedFinish,
      agreed_end: r.endDate,
      tasks: r.taskCount,
      behind_plan: r.behind.map(item),
      due_this_week: r.due.map(item),
      finished_last_week: r.done.map(item),
      milestones_next_4_weeks: r.milestones.map(item),
      programme_link: `/engagements/${engagementId}/programme`,
    };
  }

  return [
    betaZodTool({
      name: 'search_crm',
      description:
        'Find organisations, people, engagements, diary entries and enquiries whose name, title, email, sector or text contains the words. Use this first to find a record someone mentions by name.',
      inputSchema: z.object({ query: z.string().min(2).max(100) }),
      run: logged('search_crm', async ({ query }) => {
        const t = ilikeTerm(query);
        const [orgs, people, engs, diary, enqs] = await Promise.all([
          db
            .from('organisation')
            .select('id, name, kind, sector')
            .or(`name.ilike.${t},sector.ilike.${t},email.ilike.${t}`)
            .limit(10),
          db
            .from('contact')
            .select(`id, first_name, last_name, job_title, ${ORG_FK}`)
            .or(`first_name.ilike.${t},last_name.ilike.${t},email.ilike.${t},job_title.ilike.${t}`)
            .limit(10),
          db
            .from('engagement')
            .select(`id, ref, title, status, ${ENG_ORG_FK}`)
            .or(`ref.ilike.${t},title.ilike.${t},summary.ilike.${t}`)
            .limit(10),
          db
            .from('diary_entry')
            .select(DIARY_COLS)
            .or(`title.ilike.${t},location.ilike.${t},details.ilike.${t}`)
            .order('starts_at', { ascending: false })
            .limit(10),
          db
            .from('enquiry')
            .select('id, name, company, status, received_at')
            .or(`name.ilike.${t},company.ilike.${t},message.ilike.${t}`)
            .limit(10),
        ]);
        if (orgs.error || people.error || engs.error || diary.error || enqs.error)
          return fail('the search');
        return json({
          organisations: orgs.data.map((o) => ({ ...o, link: link.organisation(o.id) })),
          people: (
            people.data as unknown as {
              id: string;
              first_name: string;
              last_name: string;
              job_title: string | null;
              organisation: { id: string; name: string } | null;
            }[]
          ).map((p) => ({
            name: `${p.first_name} ${p.last_name}`,
            job_title: p.job_title,
            organisation: p.organisation?.name ?? null,
            link: link.contact(p.id),
          })),
          engagements: (
            engs.data as unknown as {
              id: string;
              ref: string;
              title: string;
              status: string;
              organisation: { name: string } | null;
            }[]
          ).map((e) => ({
            ref: e.ref,
            title: e.title,
            status: e.status,
            client: e.organisation?.name ?? null,
            link: link.engagement(e.id),
          })),
          diary: (diary.data as Diary[]).map(diaryOut),
          enquiries: enqs.data.map((q) => ({ ...q, link: link.enquiry(q.id) })),
        });
      }),
    }),

    betaZodTool({
      name: 'get_record',
      description:
        'Everything about one record: its details, related people and engagements, notes, diary, and for an engagement its programme status (behind plan, due this week, milestones, red/amber/green) and the notes written on its plan items. Notes include meeting notes written on linked diary entries. A diary entry gives its meeting notes. A plan item (programme_task) gives its dates, progress, all its notes and the names of documents attached to it (you cannot read the files themselves). Take the id from a link returned by another tool (for a plan item, the last part of /engagements/<id>/programme/<plan item id>).',
      inputSchema: z.object({
        type: z.enum([
          'organisation',
          'contact',
          'engagement',
          'programme_task',
          'enquiry',
          'diary_entry',
        ]),
        id: z.string().describe('The record id (the last part of its link)'),
      }),
      run: logged('get_record', async ({ type, id }) => {
        if (!isUuid(id)) return json({ error: 'Not a record id' });
        const notFound = json({ error: `No ${type} with that id that you can see` });
        // A record's own notes, plus meeting notes written on diary entries linked to it.
        const notesFor = async (col: string) => {
          const [own, meetings] = await Promise.all([
            db
              .from('note')
              .select('body, created_at')
              .eq(col, id)
              .order('created_at', { ascending: false })
              .limit(10),
            db
              .from('note')
              .select(
                'body, created_at, meeting:diary_entry!note_diary_entry_fkey!inner(id, title, starts_at)',
              )
              .eq(`meeting.${col}`, id)
              .order('created_at', { ascending: false })
              .limit(15),
          ]);
          const fromMeetings = (
            (meetings.data ?? []) as unknown as {
              body: string;
              created_at: string;
              meeting: { id: string; title: string; starts_at: string };
            }[]
          ).map(({ meeting, ...n }) => ({
            ...n,
            meeting: meeting.title,
            meeting_at: meeting.starts_at,
            meeting_link: link.diary(meeting.id),
          }));
          return { data: [...(own.data ?? []), ...fromMeetings] };
        };
        const diaryFor = (col: string) =>
          db
            .from('diary_entry')
            .select(DIARY_COLS)
            .eq(col, id)
            .order('starts_at', { ascending: false })
            .limit(15);

        if (type === 'organisation') {
          const [o, people, engs, notes, diary] = await Promise.all([
            db
              .from('organisation')
              .select(
                'id, name, kind, sector, website, email, phone, address, postcode, archived_at',
              )
              .eq('id', id)
              .maybeSingle(),
            db
              .from('contact')
              .select('id, first_name, last_name, job_title, email, phone, do_not_contact')
              .eq('organisation_id', id)
              .is('archived_at', null),
            db
              .from('engagement')
              .select('id, ref, title, status, start_date, end_date, value_gbp')
              .eq('organisation_id', id),
            notesFor('organisation_id'),
            diaryFor('organisation_id'),
          ]);
          if (!o.data) return notFound;
          return json({
            ...o.data,
            link: link.organisation(id),
            people: (people.data ?? []).map((p) => ({ ...p, link: link.contact(p.id) })),
            engagements: (engs.data ?? []).map((e) => ({ ...e, link: link.engagement(e.id) })),
            notes: notes.data ?? [],
            diary: ((diary.data ?? []) as Diary[]).map(diaryOut),
          });
        }

        if (type === 'contact') {
          const [c, roles, notes, diary] = await Promise.all([
            db
              .from('contact')
              .select(
                `id, first_name, last_name, job_title, email, phone, mobile, lawful_basis, do_not_contact, archived_at, ${ORG_FK}`,
              )
              .eq('id', id)
              .maybeSingle(),
            db
              .from('engagement_contact')
              .select(
                'role, engagement:engagement!engagement_contact_tenant_id_engagement_id_fkey(id, ref, title, status)',
              )
              .eq('contact_id', id),
            notesFor('contact_id'),
            diaryFor('contact_id'),
          ]);
          if (!c.data) return notFound;
          const org = (c.data as unknown as { organisation: { id: string; name: string } | null })
            .organisation;
          return json({
            ...c.data,
            organisation: org ? { name: org.name, link: link.organisation(org.id) } : null,
            link: link.contact(id),
            engagements: (
              (roles.data ?? []) as unknown as {
                role: string | null;
                engagement: { id: string; ref: string; title: string; status: string } | null;
              }[]
            )
              .filter((r) => r.engagement)
              .map((r) => ({
                ...r.engagement!,
                role: r.role,
                link: link.engagement(r.engagement!.id),
              })),
            notes: notes.data ?? [],
            diary: ((diary.data ?? []) as Diary[]).map(diaryOut),
          });
        }

        if (type === 'engagement') {
          const [e, people, notes, diary, programme, planNotes] = await Promise.all([
            db
              .from('engagement')
              .select(
                `id, ref, title, status, start_date, end_date, value_gbp, summary, folder_url, archived_at, ${ENG_ORG_FK}`,
              )
              .eq('id', id)
              .maybeSingle(),
            db
              .from('engagement_contact')
              .select(
                'role, contact:contact!engagement_contact_tenant_id_contact_id_fkey(id, first_name, last_name, job_title)',
              )
              .eq('engagement_id', id),
            notesFor('engagement_id'),
            diaryFor('engagement_id'),
            programmeStatus(id),
            db
              .from('note')
              .select(
                'body, created_at, task:programme_task!note_programme_task_fkey!inner(id, name, engagement_id)',
              )
              .eq('task.engagement_id', id)
              .order('created_at', { ascending: false })
              .limit(40),
          ]);
          if (!e.data) return notFound;
          const org = (e.data as unknown as { organisation: { id: string; name: string } | null })
            .organisation;
          return json({
            ...e.data,
            organisation: org ? { name: org.name, link: link.organisation(org.id) } : null,
            link: link.engagement(id),
            people: (
              (people.data ?? []) as unknown as {
                role: string | null;
                contact: {
                  id: string;
                  first_name: string;
                  last_name: string;
                  job_title: string | null;
                } | null;
              }[]
            )
              .filter((p) => p.contact)
              .map((p) => ({
                name: `${p.contact!.first_name} ${p.contact!.last_name}`,
                job_title: p.contact!.job_title,
                role: p.role,
                link: link.contact(p.contact!.id),
              })),
            notes: notes.data ?? [],
            diary: ((diary.data ?? []) as Diary[]).map(diaryOut),
            programme,
            plan_item_notes: (
              (planNotes.data ?? []) as unknown as {
                body: string;
                created_at: string;
                task: { id: string; name: string } | null;
              }[]
            ).map((n) => ({
              plan_item: n.task?.name,
              link: n.task ? link.planItem(id, n.task.id) : undefined,
              body: n.body,
              created_at: n.created_at,
            })),
          });
        }

        if (type === 'programme_task') {
          const [t, notes, docs] = await Promise.all([
            db
              .from('programme_task')
              .select(
                'id, engagement_id, name, duration_days, start_no_earlier_than, percent_complete, notes',
              )
              .eq('id', id)
              .maybeSingle(),
            db
              .from('note')
              .select('body, created_at')
              .eq('programme_task_id', id)
              .order('created_at', { ascending: false })
              .limit(50),
            db
              .from('plan_document')
              .select('file_name, size_bytes, created_at')
              .eq('programme_task_id', id)
              .order('created_at', { ascending: false })
              .limit(50),
          ]);
          if (!t.data) return notFound;
          return json({
            ...t.data,
            link: link.planItem(t.data.engagement_id, id),
            engagement_link: link.engagement(t.data.engagement_id),
            notes: notes.data ?? [],
            // Names only: Rivet can say what is attached but does not read the files.
            documents: docs.data ?? [],
          });
        }

        if (type === 'enquiry') {
          const q = await db
            .from('enquiry')
            .select(
              'id, source, name, company, email, business_size, message, status, received_at, contact_id',
            )
            .eq('id', id)
            .maybeSingle();
          if (!q.data) return notFound;
          return json({
            ...q.data,
            link: link.enquiry(id),
            contact_link: q.data.contact_id ? link.contact(q.data.contact_id) : null,
          });
        }

        const [d, dNotes] = await Promise.all([
          db
            .from('diary_entry')
            .select(`${DIARY_COLS}, details, organisation_id, contact_id, engagement_id`)
            .eq('id', id)
            .maybeSingle(),
          db
            .from('note')
            .select('body, created_at')
            .eq('diary_entry_id', id)
            .order('created_at', { ascending: false })
            .limit(30),
        ]);
        if (!d.data) return notFound;
        return json({
          ...diaryOut(d.data as Diary),
          details: d.data.details,
          meeting_notes: dNotes.data ?? [],
          organisation_link: d.data.organisation_id
            ? link.organisation(d.data.organisation_id)
            : null,
          contact_link: d.data.contact_id ? link.contact(d.data.contact_id) : null,
          engagement_link: d.data.engagement_id ? link.engagement(d.data.engagement_id) : null,
        });
      }),
    }),

    betaZodTool({
      name: 'list_engagements',
      description:
        'All engagements (client projects), optionally only those with a status: proposed, active, on_hold or closed. Includes client, dates and value in pounds.',
      inputSchema: z.object({
        status: z.enum(['proposed', 'active', 'on_hold', 'closed']).optional(),
      }),
      run: logged('list_engagements', async ({ status }) => {
        let q = db
          .from('engagement')
          .select(`id, ref, title, status, start_date, end_date, value_gbp, ${ENG_ORG_FK}`)
          .is('archived_at', null)
          .order('ref', { ascending: false })
          .limit(200);
        if (status) q = q.eq('status', status);
        const r = await q;
        if (r.error) return fail('engagements', r.error.code);
        return json(
          (
            r.data as unknown as (Record<string, unknown> & {
              id: string;
              organisation: { id: string; name: string } | null;
            })[]
          ).map(({ organisation, ...e }) => ({
            ...e,
            client: organisation?.name ?? null,
            client_link: organisation ? link.organisation(organisation.id) : null,
            link: link.engagement(e.id),
          })),
        );
      }),
    }),

    betaZodTool({
      name: 'list_diary',
      description:
        'Diary entries (meetings, calls, tasks, deadlines) between two UK dates inclusive, YYYY-MM-DD. Times are returned in UTC; the UK is on GMT in winter and BST (UTC+1) in summer.',
      inputSchema: z.object({
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        kind: z.enum(['meeting', 'call', 'task', 'deadline']).optional(),
      }),
      run: logged('list_diary', async ({ from, to, kind }) => {
        const start = londonToUtc(from);
        const endDay = londonToUtc(to);
        if (!start || !endDay) return json({ error: 'Dates must be real dates, YYYY-MM-DD' });
        const end = new Date(Date.parse(endDay) + 86_400_000).toISOString();
        let q = db
          .from('diary_entry')
          .select(`${DIARY_COLS}, organisation_id, engagement_id, contact_id`)
          .gte('starts_at', start)
          .lt('starts_at', end)
          .order('starts_at')
          .limit(200);
        if (kind) q = q.eq('kind', kind);
        const r = await q;
        if (r.error) return fail('the diary', r.error.code);
        return json(
          r.data.map((d) => ({
            ...diaryOut(d as Diary),
            organisation_link: d.organisation_id ? link.organisation(d.organisation_id) : null,
            engagement_link: d.engagement_id ? link.engagement(d.engagement_id) : null,
            // The person the entry is with, if any (for example, to email about a change).
            contact_link: d.contact_id ? link.contact(d.contact_id) : null,
          })),
        );
      }),
    }),

    betaZodTool({
      name: 'list_enquiries',
      description:
        'Website enquiries, newest first, optionally by status: new, contacted, converted or closed.',
      inputSchema: z.object({
        status: z.enum(['new', 'contacted', 'converted', 'closed']).optional(),
      }),
      run: logged('list_enquiries', async ({ status }) => {
        let q = db
          .from('enquiry')
          .select('id, name, company, business_size, message, status, received_at')
          .order('received_at', { ascending: false })
          .limit(100);
        if (status) q = q.eq('status', status);
        const r = await q;
        if (r.error) return fail('enquiries', r.error.code);
        return json(r.data.map((q) => ({ ...q, link: link.enquiry(q.id) })));
      }),
    }),

    betaZodTool({
      name: 'list_follow_ups',
      description:
        'Follow-ups due: sent quotes to chase (by their follow-up date) and next steps on open deals, overdue first, up to 7 days ahead. Each has the contact\'s name and email when there is one. Use for "what should I chase", "follow-ups today" or before drafting chasers.',
      inputSchema: z.object({}),
      run: logged('list_follow_ups', async () => {
        const today = londonDate(new Date().toISOString());
        const items = await loadFollowUps(db, today);
        return json(
          items
            .sort((a, b) => a.due.localeCompare(b.due))
            .map((f) => ({
              kind: f.kind,
              title: f.title,
              company: f.company,
              contact: f.contactName,
              contact_link: f.contactId ? link.contact(f.contactId) : null,
              due: f.due,
              overdue: f.due < today,
              what: f.what,
              value_gbp: f.value,
              link: f.link,
            })),
        );
      }),
    }),

    betaZodTool({
      name: 'last_contact',
      description:
        'For each current contact: the date of the last diary entry with them (up to today) and the last note about them, oldest first. Use for "who haven\'t I spoken to lately".',
      inputSchema: z.object({
        not_since_days: z
          .number()
          .int()
          .min(1)
          .max(3650)
          .optional()
          .describe('Only people with nothing for at least this many days'),
      }),
      run: logged('last_contact', async ({ not_since_days }) => {
        const now = new Date().toISOString();
        const [people, diary, notes] = await Promise.all([
          db
            .from('contact')
            .select(`id, first_name, last_name, do_not_contact, ${ORG_FK}`)
            .is('archived_at', null)
            .limit(1000),
          db
            .from('diary_entry')
            .select('contact_id, starts_at')
            .not('contact_id', 'is', null)
            .lte('starts_at', now)
            .limit(5000),
          db
            .from('note')
            .select('contact_id, created_at')
            .not('contact_id', 'is', null)
            .limit(5000),
        ]);
        if (people.error || diary.error || notes.error) return fail('contacts');
        const latest = new Map<string, string>();
        const bump = (id: string | null, at: string) => {
          if (id && (!latest.has(id) || latest.get(id)! < at)) latest.set(id, at);
        };
        for (const d of diary.data) bump(d.contact_id, d.starts_at);
        for (const n of notes.data) bump(n.contact_id, n.created_at);
        const cutoff = not_since_days
          ? new Date(Date.now() - not_since_days * 86_400_000).toISOString()
          : null;
        const rows = (
          people.data as unknown as {
            id: string;
            first_name: string;
            last_name: string;
            do_not_contact: boolean;
            organisation: { name: string } | null;
          }[]
        )
          .map((p) => ({
            name: `${p.first_name} ${p.last_name}`,
            organisation: p.organisation?.name ?? null,
            do_not_contact: p.do_not_contact,
            last_contact: latest.get(p.id) ?? null,
            link: link.contact(p.id),
          }))
          .filter((p) => !cutoff || !p.last_contact || p.last_contact < cutoff)
          .sort((a, b) => (a.last_contact ?? '').localeCompare(b.last_contact ?? ''));
        return json(rows);
      }),
    }),

    betaZodTool({
      name: 'progress_report',
      description:
        "This week's progress report across all active engagements: red/amber/green flags with reasons, tasks behind plan, due this week, finished last week and milestones in the next four weeks.",
      inputSchema: z.object({}),
      run: logged('progress_report', async () => {
        const r = await previewWeeklyReport();
        return json({
          as_at: r.today,
          week_start: r.weekStart,
          counts: r.counts,
          engagements: r.engagements.map((e) => ({
            ref: e.ref,
            title: e.title,
            client: e.organisation,
            flag: e.rag,
            reasons: e.reasons,
            percent_complete: e.percent,
            planned_finish: e.plannedFinish,
            behind_plan: e.behind.map((i) => ({
              name: i.name,
              planned_finish: i.date,
              percent: i.percent,
              working_days_late: i.daysLate,
              critical: i.critical,
            })),
            due_this_week: e.due.map((i) => ({ name: i.name, due: i.date, percent: i.percent })),
            finished_last_week: e.done.map((i) => ({ name: i.name, finished: i.date })),
            milestones: e.milestones.map((i) => ({ name: i.name, date: i.date })),
            link: link.engagement(e.id),
            programme_link: `/engagements/${e.id}/programme`,
          })),
          report_link: '/reports/this-week',
        });
      }),
    }),
  ];
}
