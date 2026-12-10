-- Ask: the CRM's read-only assistant (Claude). Every question is kept with its answer, the tools
-- it used and the tokens it cost, as the ISO/IEC 42001 record of what the AI was asked and said.
-- Append-only: a question is never edited or deleted. People see their own questions; admins see
-- everyone's in the tenant. The assistant reads the CRM as the person asking (their own session,
-- so row-level security applies) and has no tool that changes anything.

create table public.assistant_question (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  question text not null check (char_length(question) between 1 and 2000),
  answer text check (char_length(answer) <= 20000),
  outcome text not null check (outcome in ('answered', 'declined', 'error', 'limit')),
  -- What it looked at and could link to:
  -- { "calls": [{ "tool": "search_crm", "input": "{\"query\":\"steel\"}" }], "links": ["/engagements/..."] }
  -- (tool inputs cut to 80 characters).
  tools jsonb not null default '{}'::jsonb,
  model text check (char_length(model) <= 100),
  input_tokens integer check (input_tokens >= 0),
  output_tokens integer check (output_tokens >= 0),
  duration_ms integer check (duration_ms >= 0),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (tenant_id, id)
);
create index assistant_question_user_idx on public.assistant_question (tenant_id, created_by, created_at desc);
comment on table public.assistant_question is
  'Questions asked of the CRM assistant, its answers and the tools it used (ISO 42001 record). data_class: personal.';

select app.apply_spine_rules('public.assistant_question', 'append_only');

-- Your own questions, or everyone's if you're an admin.
drop policy assistant_question_select_own_tenant on public.assistant_question;
create policy assistant_question_select_own on public.assistant_question for select to authenticated
  using (tenant_id = (select app.tenant_id())
         and (created_by = (select auth.uid()) or (select app.is_admin())));

-- Anyone signed in (viewers included: asking changes nothing) records their own questions.
create policy assistant_question_insert_own on public.assistant_question for insert to authenticated
  with check (tenant_id = (select app.tenant_id()) and created_by = (select auth.uid()));
