-- IronBridge HQ: the sales pipeline (CRM module). A deal is work we're trying to win: a company,
-- a person, a value and a stage. Winning one starts an engagement; the deal keeps the link.
--   lead         an enquiry or idea, not yet qualified
--   qualified    a real need, budget and someone who can say yes
--   proposal     a quote or proposal has gone out
--   negotiation  talking terms
--   won / lost   closed (closed_on is set; a lost deal keeps its reason)

create table public.deal (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  title text not null check (char_length(title) between 1 and 120),
  organisation_id uuid not null,
  contact_id uuid,
  enquiry_id uuid,
  engagement_id uuid,
  owner_id uuid,
  stage text not null default 'lead'
    check (stage in ('lead', 'qualified', 'proposal', 'negotiation', 'won', 'lost')),
  value_gbp numeric(12, 2) not null default 0 check (value_gbp between 0 and 100000000),
  probability integer check (probability between 0 and 100),
  expected_close date,
  closed_on date,
  lost_reason text check (char_length(lost_reason) <= 300),
  notes text check (char_length(notes) <= 2000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  check ((stage in ('won', 'lost')) = (closed_on is not null)),
  check (stage = 'lost' or lost_reason is null),
  foreign key (tenant_id, organisation_id) references public.organisation (tenant_id, id),
  foreign key (tenant_id, contact_id) references public.contact (tenant_id, id) on delete set null (contact_id),
  foreign key (tenant_id, enquiry_id) references public.enquiry (tenant_id, id) on delete set null (enquiry_id),
  foreign key (tenant_id, engagement_id) references public.engagement (tenant_id, id) on delete set null (engagement_id),
  foreign key (tenant_id, owner_id) references public.app_user (tenant_id, id)
);
create index deal_stage_idx on public.deal (tenant_id, stage, expected_close);
create index deal_org_idx on public.deal (tenant_id, organisation_id);
comment on table public.deal is 'Sales pipeline: work we are trying to win (CRM module).';
select app.apply_spine_rules('public.deal', 'standard');
select app.apply_module_rules('public.deal', 'crm', true);
