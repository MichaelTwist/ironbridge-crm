'use client';

import { ITEM_STATUSES } from '@/lib/marketing-plan';
import { label } from '@/lib/schemas';
import { setItemStatus } from './actions';

/** Changes an activity's status as soon as a new one is picked. */
export function StatusSelect({ id, status, back }: { id: string; status: string; back: string }) {
  return (
    <form action={setItemStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      <label className="sr-only" htmlFor={`status-${id}`}>
        Status
      </label>
      <select
        id={`status-${id}`}
        name="status"
        defaultValue={status}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="min-h-9 rounded-tile border border-line bg-surface px-2 text-sm"
      >
        {ITEM_STATUSES.map((s) => (
          <option key={s} value={s}>
            {label(s)}
          </option>
        ))}
      </select>
    </form>
  );
}
