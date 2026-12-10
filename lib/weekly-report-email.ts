/**
 * The Monday progress report as an email (HTML and plain text). Pure functions, unit-tested,
 * shared with the weekly-report Edge Function (hence the .ts import extensions).
 * Inline styles are fine here: email clients ignore stylesheets, and the CRM's CSP doesn't apply.
 */
import { formatPlainDate } from './time.ts';
import {
  RAG_LABEL,
  type EngagementReport,
  type ReportItem,
  type WeeklyReport,
} from './weekly-report.ts';

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

const RAG_COLOUR = { red: '#a5291a', amber: '#b26a00', green: '#1f7a4d' } as const;
const base = (crmUrl: string) => crmUrl.replace(/\/$/, '');

export function reportSubject(r: WeeklyReport): string {
  const { red, amber, green } = r.counts;
  return `Progress report, week of ${formatPlainDate(r.weekStart)}: ${red} red, ${amber} amber, ${green} green`;
}

const itemText = (i: ReportItem, kind: 'done' | 'due' | 'behind' | 'milestone') => {
  const date = formatPlainDate(i.date);
  if (kind === 'done') return `${i.name} (finished ${date})`;
  if (kind === 'behind')
    return `${i.name}: planned to finish ${date}, ${i.percent}% done, ${i.daysLate} working day${i.daysLate === 1 ? '' : 's'} late${i.critical ? ' (critical)' : ''}`;
  if (kind === 'milestone') return `${i.name} (${date})`;
  return `${i.name} (due ${date}, ${i.percent}% done)`;
};

const SECTIONS = [
  ['behind', 'Behind plan', 'behind'],
  ['due', 'Due this week', 'due'],
  ['done', 'Finished last week', 'done'],
  ['milestones', 'Milestones in the next four weeks', 'milestone'],
] as const;

function engagementText(e: EngagementReport, crmUrl: string): string {
  const lines = [
    `${RAG_LABEL[e.rag].toUpperCase()}  ${e.ref} ${e.title}${e.organisation ? `, ${e.organisation}` : ''}`,
    `  ${e.reasons.join('. ')}. ${e.percent}% complete.` +
      (e.plannedFinish ? ` Planned finish ${formatPlainDate(e.plannedFinish)}.` : ''),
  ];
  for (const [key, heading, kind] of SECTIONS) {
    if (!e[key].length) continue;
    lines.push(`  ${heading}:`);
    for (const i of e[key]) lines.push(`  - ${itemText(i, kind)}`);
  }
  if (crmUrl) lines.push(`  ${base(crmUrl)}/engagements/${e.id}/programme`);
  return lines.join('\n');
}

export function reportText(r: WeeklyReport, crmUrl: string, reportId?: string): string {
  const { red, amber, green } = r.counts;
  return [
    `Progress report for the week of ${formatPlainDate(r.weekStart)}`,
    `${red} red, ${amber} amber, ${green} green`,
    '',
    r.engagements.length
      ? r.engagements.map((e) => engagementText(e, crmUrl)).join('\n\n')
      : 'No active engagements.',
    '',
    crmUrl && reportId ? `Open the report in the CRM: ${base(crmUrl)}/reports/${reportId}` : '',
  ].join('\n');
}

function engagementHtml(e: EngagementReport, crmUrl: string): string {
  const colour = RAG_COLOUR[e.rag];
  const title = `${esc(e.ref)} ${esc(e.title)}`;
  const linked = crmUrl
    ? `<a href="${esc(base(crmUrl))}/engagements/${esc(e.id)}/programme" style="color:#1565b8">${title}</a>`
    : title;
  const sections = SECTIONS.filter(([key]) => e[key].length)
    .map(
      ([key, heading, kind]) =>
        `<p style="margin:12px 0 4px;font-weight:600">${heading}</p><ul style="margin:0;padding-left:20px">${e[
          key
        ]
          .map((i) => `<li style="margin:2px 0">${esc(itemText(i, kind))}</li>`)
          .join('')}</ul>`,
    )
    .join('');
  return `<div style="border:1px solid #e3e0d9;border-left:6px solid ${colour};border-radius:10px;padding:14px 16px;margin:0 0 14px">
<p style="margin:0"><span style="display:inline-block;background:${colour};color:#ffffff;border-radius:6px;padding:2px 8px;font-size:12px;font-weight:700">${RAG_LABEL[e.rag]}</span> <strong>${linked}</strong></p>
<p style="margin:4px 0 0;color:#5b636b">${esc(e.organisation ?? '')}</p>
<p style="margin:8px 0 0">${esc(e.reasons.join('. '))}. ${e.percent}% complete.${e.plannedFinish ? ` Planned finish ${esc(formatPlainDate(e.plannedFinish))}.` : ''}</p>
${sections}
</div>`;
}

export function reportHtml(r: WeeklyReport, crmUrl: string, reportId?: string): string {
  const { red, amber, green } = r.counts;
  const open =
    crmUrl && reportId
      ? `<p style="margin:16px 0 0"><a href="${esc(base(crmUrl))}/reports/${esc(reportId)}" style="color:#1565b8">Open the report in the CRM</a></p>`
      : '';
  return `<div style="font-family:Montserrat,Arial,sans-serif;color:#2b3238;max-width:680px">
<h2 style="margin:0 0 4px">Progress report</h2>
<p style="margin:0 0 16px;color:#5b636b">Week of ${esc(formatPlainDate(r.weekStart))}: ${red} red, ${amber} amber, ${green} green</p>
${r.engagements.length ? r.engagements.map((e) => engagementHtml(e, crmUrl)).join('\n') : '<p>No active engagements.</p>'}
${open}
<p style="margin:16px 0 0;color:#5b636b;font-size:12px">Red: a critical task is behind plan or the finish is past the agreed end date. Amber: another task is behind plan, or there is no programme yet.</p>
</div>`;
}
