import 'server-only';
import { bridgeScore, type BridgeScore } from '@/lib/discovery';
import { must } from '@/lib/data/db';
import { supabaseServer } from '@/lib/supabase/server';

export type SessionSummary = {
  id: string;
  held_on: string;
  engagement_id: string | null;
  notes: string | null;
  score: BridgeScore;
};

/** A client's discovery sessions, newest first, each with its Bridge Score. */
export async function loadDiscoverySessions(organisationId: string): Promise<SessionSummary[]> {
  const supabase = await supabaseServer();
  const sessions = must(
    await supabase
      .from('discovery_session')
      .select('id, held_on, engagement_id, notes')
      .eq('organisation_id', organisationId)
      .order('held_on', { ascending: false })
      .order('created_at', { ascending: false }),
    'discovery sessions',
  );
  if (!sessions.length) return [];
  const answers = must(
    await supabase
      .from('discovery_answer')
      .select('session_id, category, score')
      .in(
        'session_id',
        sessions.map((s) => s.id),
      ),
    'discovery answers',
  );
  return sessions.map((s) => ({
    ...s,
    score: bridgeScore(answers.filter((a) => a.session_id === s.id)),
  }));
}

export type SessionWithClient = SessionSummary & {
  organisation: { id: string; name: string } | null;
};

/** Every client's discovery sessions, newest first, each with its Bridge Score. */
export async function loadAllDiscoverySessions(): Promise<SessionWithClient[]> {
  const supabase = await supabaseServer();
  const sessions = must(
    await supabase
      .from('discovery_session')
      .select(
        'id, held_on, engagement_id, notes, organisation:organisation!discovery_session_tenant_id_organisation_id_fkey(id, name)',
      )
      .order('held_on', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(500),
    'discovery sessions',
  );
  if (!sessions.length) return [];
  const answers = must(
    await supabase
      .from('discovery_answer')
      .select('session_id, category, score')
      .in(
        'session_id',
        sessions.map((s) => s.id),
      ),
    'discovery answers',
  );
  return sessions.map((s) => ({
    ...s,
    score: bridgeScore(answers.filter((a) => a.session_id === s.id)),
  }));
}
