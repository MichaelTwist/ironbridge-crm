'use client';

import { useState } from 'react';
import { Select } from '@/components/ActionForm';

type Option = { value: string; label: string };

/**
 * Company, then person: once a company is chosen, the person list shows only that company's
 * people, so you can't pick someone from the wrong client.
 */
export function CompanyPeople({
  companies,
  people,
  organisationId,
  contactId,
}: {
  companies: Option[];
  people: (Option & { organisationId: string | null })[];
  organisationId?: string | null;
  contactId?: string | null;
}) {
  const [org, setOrg] = useState(organisationId ?? '');
  const shown = people.filter((p) => p.organisationId === org);
  return (
    <div
      className="grid gap-4 sm:grid-cols-2"
      onChange={(e) => {
        const t = e.target as unknown as HTMLSelectElement;
        if (t.name === 'organisation_id') setOrg(t.value);
      }}
    >
      <Select
        name="organisation_id"
        label="Company"
        options={companies}
        defaultValue={organisationId}
        blank="Choose a company"
        required
      />
      <Select
        key={org}
        name="contact_id"
        label="Main contact"
        options={shown}
        defaultValue={shown.some((p) => p.value === contactId) ? contactId : ''}
        blank={
          org
            ? shown.length
              ? 'Nobody in particular'
              : 'No people at this company yet'
            : 'Choose a company first'
        }
      />
    </div>
  );
}
