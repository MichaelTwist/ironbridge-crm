import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { ASSISTANT_MODEL } from './run';
import { templateSummary, usesOnlyListFigures, type RecSummaryInput } from './rec-summary';

const apiKey = () => (process.env.ANTHROPIC_API_KEY ?? '').trim().replace(/^["']|["']$/g, '');

const SYSTEM = `You are Rivet, the assistant inside IronBridge HQ at IronBridge Applied Solutions, a UK consultancy.
Write a short summary (3 to 5 sentences, under 120 words) of a client's "What to build next" list for the client to read.
Rules:
- Use only the facts and figures in the list you are given. Never add numbers, names, promises or advice that are not in it.
- Money: whole pounds exactly as given, for example £13,200. Payback in months as given.
- Say "per year" for yearly figures (for example £13,200 per year), never "a year".
- Process first: if there is a "fix_first" item, say to change that process before building anything.
- Mention the best quick win and the next bigger build if there are any.
- If any item needs an AI impact assessment, say we will do one before using AI on personal data.
- UK English, warm and plain, no jargon, no bullet points, no headings. Don't mention Ingots, credits or internal scores.
Reply with the summary text only.`;

/** Rivet's draft for a person to check. Falls back to the figures-only draft if needed. */
export async function draftRecSummary(
  input: RecSummaryInput,
): Promise<{ body: string; model: string }> {
  const key = apiKey();
  if (!key) return { body: templateSummary(input), model: 'figures-only' };
  try {
    const client = new Anthropic({ apiKey: key });
    const res = await client.messages.create({
      model: ASSISTANT_MODEL,
      max_tokens: 1000,
      system: SYSTEM,
      messages: [{ role: 'user', content: JSON.stringify(input) }],
    });
    const body = res.content
      .map((c) => (c.type === 'text' ? c.text : ''))
      .join('')
      .trim();
    if (body && body.length <= 4000 && usesOnlyListFigures(body, input))
      return { body, model: ASSISTANT_MODEL };
    console.warn('[rec-summary] draft strayed from the list; using the figures-only draft');
  } catch (e) {
    console.error('[rec-summary]', e instanceof Error ? e.message : e);
  }
  return { body: templateSummary(input), model: 'figures-only' };
}
