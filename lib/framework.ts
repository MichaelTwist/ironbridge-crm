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
};

/** A task to add, with the keys of the tasks it follows (existing task ids or new keys). */
export type PlannedTask = {
  key: string;
  stageId: string;
  name: string;
  durationDays: number;
  follows: string[];
};

/** The name of the milestone that closes a stage. */
export const gateName = (stageName: string) => `${stageName} gate`;

/**
 * Plans the tasks for the chosen stages, in order. Each stage's tasks run one after another and
 * end in a gate milestone. A stage marked starts_with_previous runs alongside the stage before it
 * (when that stage is also being added); the next stage then waits for both gates. The first
 * tasks follow `after`: the open ends of the existing programme, so a second round of stages
 * carries on from where the first finished.
 */
export function planFramework(
  stages: FrameworkStage[],
  templates: TaskTemplate[],
  after: string[] = [],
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
        follows,
      });
      follows = [key];
    });
    const gate = `s${stage.position}-gate`;
    out.push({
      key: gate,
      stageId: stage.id,
      name: gateName(stage.name),
      durationDays: 0,
      follows,
    });
    frontier = alongside ? [...frontier, gate] : [gate];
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

/** Parses the Settings box of standard tasks: one per line, "Task name | days" (days optional). */
export function parseTaskLines(
  text: string,
): { ok: true; tasks: { name: string; duration_days: number }[] } | { ok: false; error: string } {
  const tasks: { name: string; duration_days: number }[] = [];
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line) continue;
    const [namePart, daysPart] = line.split('|').map((p) => p.trim());
    const name = namePart ?? '';
    if (name.length < 1 || name.length > 200)
      return { ok: false, error: `Line ${i + 1}: give the task a name (up to 200 characters)` };
    let days = 1;
    if (daysPart !== undefined && daysPart !== '') {
      if (!/^\d+$/.test(daysPart) || Number(daysPart) > 1000)
        return { ok: false, error: `Line ${i + 1}: days must be a whole number from 0 to 1000` };
      days = Number(daysPart);
    }
    tasks.push({ name, duration_days: days });
  }
  if (tasks.length > 30) return { ok: false, error: 'Keep it to 30 tasks or fewer per stage' };
  return { ok: true, tasks };
}

/** Parses the Settings box of gate checklist items: one per line. */
export function parseGateLines(
  text: string,
): { ok: true; items: string[] } | { ok: false; error: string } {
  const items: string[] = [];
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line) continue;
    if (line.length > 200)
      return { ok: false, error: `Line ${i + 1}: keep each item under 200 characters` };
    items.push(line);
  }
  if (items.length > 30) return { ok: false, error: 'Keep it to 30 items or fewer per stage' };
  return { ok: true, items };
}
