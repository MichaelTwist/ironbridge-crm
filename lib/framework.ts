/**
 * The delivery framework (FORGE to begin with): turning its stages into programme tasks, and
 * working out how far each stage has got. Pure functions, unit-tested; the names and contents
 * come from the database, so they can be changed in Settings without touching this code.
 */

export type FrameworkStage = {
  id: string;
  position: number;
  name: string;
  summary: string | null;
  starts_with_previous: boolean;
};
export type TaskTemplate = {
  stage_id: string;
  name: string;
  duration_days: number;
  sort_order: number;
  credits: number;
};
export type GateTemplate = {
  id: string;
  stage_id: string;
  body: string;
  sort_order: number;
  duration_days: number;
  credits: number;
};

/** A task to add, with the keys of the tasks it follows (existing task ids or new keys). */
export type PlannedTask = {
  key: string;
  stageId: string;
  name: string;
  durationDays: number;
  credits: number;
  gateItemId: string | null;
  follows: string[];
};

/**
 * Plans the tasks for the chosen stages, in order. Each stage's standard tasks run one after
 * another; its gate checklist items follow as sub-tasks (side by side, after the last standard
 * task), and the stage is finished when they all are. A stage marked starts_with_previous runs
 * alongside the stage before it (when that stage is also being added); the next stage then waits
 * for both. The first tasks follow `after`: the open ends of the existing programme, so a second
 * round of stages carries on from where the first finished.
 */
export function planFramework(
  stages: FrameworkStage[],
  templates: TaskTemplate[],
  after: string[] = [],
  gates: GateTemplate[] = [],
): PlannedTask[] {
  const ordered = [...stages].sort((a, b) => a.position - b.position);
  const out: PlannedTask[] = [];
  let frontier = [...after];
  let previousStart = [...after];
  ordered.forEach((stage, i) => {
    const alongside = i > 0 && stage.starts_with_previous;
    const start = alongside ? previousStart : frontier;
    const own = templates
      .filter((t) => t.stage_id === stage.id)
      .sort((a, b) => a.sort_order - b.sort_order);
    let follows = start;
    own.forEach((t, j) => {
      const key = `s${stage.position}-t${j + 1}`;
      out.push({
        key,
        stageId: stage.id,
        name: t.name,
        durationDays: t.duration_days,
        credits: t.credits,
        gateItemId: null,
        follows,
      });
      follows = [key];
    });
    const checks = gates
      .filter((g) => g.stage_id === stage.id)
      .sort((a, b) => a.sort_order - b.sort_order);
    const ends = checks.length
      ? checks.map((g, j) => {
          const key = `s${stage.position}-g${j + 1}`;
          out.push({
            key,
            stageId: stage.id,
            name: g.body,
            durationDays: g.duration_days,
            credits: g.credits,
            gateItemId: g.id,
            follows,
          });
          return key;
        })
      : follows;
    frontier = alongside ? [...frontier, ...ends] : [...ends];
    previousStart = start;
  });
  return out;
}

/** Tasks that nothing follows: where new work should carry on from. */
export function openEnds(
  taskIds: string[],
  links: { predecessor_id: string; successor_id: string }[],
): string[] {
  const hasSuccessor = new Set(links.map((l) => l.predecessor_id));
  return taskIds.filter((id) => !hasSuccessor.has(id));
}

export type StageStatus = 'not_started' | 'in_progress' | 'gate_passed';

/**
 * How far a stage has got. The gate is passed when every checklist item is ticked; otherwise the
 * stage is in progress once any task has progress or any item is ticked.
 */
export function stageStatus(input: {
  gateItems: number;
  ticked: number;
  taskPercents: number[];
}): StageStatus {
  if (input.gateItems > 0 && input.ticked >= input.gateItems) return 'gate_passed';
  if (input.ticked > 0 || input.taskPercents.some((p) => p > 0)) return 'in_progress';
  return 'not_started';
}

/** The first letters of the stage names, e.g. FORGE. */
export const acronym = (stages: { name: string; position: number }[]) =>
  [...stages]
    .sort((a, b) => a.position - b.position)
    .map((s) => s.name.trim().charAt(0).toUpperCase())
    .join('');

export type TemplateLine = { name: string; duration_days: number; credits: number };

/**
 * Parses a Settings box: one line each, as "name | working days | credits". Days and credits are
 * optional (defaults given), so a plain list of names also works.
 */
export function parseTemplateLines(
  text: string,
  what: 'task' | 'item',
  defaults: { days: number; credits: number },
): { ok: true; lines: TemplateLine[] } | { ok: false; error: string } {
  const lines: TemplateLine[] = [];
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line) continue;
    const [namePart, daysPart, creditsPart, ...rest] = line.split('|').map((p) => p.trim());
    const n = i + 1;
    if (rest.length) return { ok: false, error: `Line ${n}: use at most two | marks` };
    const name = namePart ?? '';
    if (name.length < 1 || name.length > 200)
      return { ok: false, error: `Line ${n}: give the ${what} a name (up to 200 characters)` };
    let days = defaults.days;
    if (daysPart) {
      if (!/^\d+$/.test(daysPart) || Number(daysPart) > 1000)
        return { ok: false, error: `Line ${n}: days must be a whole number from 0 to 1000` };
      days = Number(daysPart);
    }
    let credits = defaults.credits;
    if (creditsPart) {
      if (!/^\d{1,6}(\.\d)?$/.test(creditsPart))
        return { ok: false, error: `Line ${n}: credits must be a number like 2 or 1.5` };
      credits = Number(creditsPart);
    }
    lines.push({ name, duration_days: days, credits });
  }
  if (lines.length > 30) return { ok: false, error: `Keep it to 30 ${what}s or fewer per stage` };
  return { ok: true, lines };
}

/** Writes template lines back out for the Settings box. */
export const formatTemplateLines = (lines: TemplateLine[]) =>
  lines.map((l) => `${l.name} | ${l.duration_days} | ${l.credits}`).join('\n');
