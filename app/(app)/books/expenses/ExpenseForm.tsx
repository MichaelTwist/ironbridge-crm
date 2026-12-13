import { ActionForm, Checkbox, Select, SubmitButton, TextInput } from '@/components/ActionForm';
import { loadBooksSetting, loadExpenseCategories } from '@/lib/data/books';
import { engagementOptions } from '@/lib/data/options';
import { PAID_BY, label } from '@/lib/schemas';
import { londonDate } from '@/lib/time';
import { saveExpense } from './actions';

type Expense = {
  id: string;
  spent_on: string;
  supplier: string;
  description: string;
  category_id: string;
  net: number;
  vat: number;
  paid_by: string;
  engagement_id: string | null;
  rechargeable: boolean;
  receipt_url: string | null;
};

export async function ExpenseForm({ expense }: { expense?: Expense }) {
  const [categories, engagements, settings] = await Promise.all([
    loadExpenseCategories(),
    engagementOptions(),
    loadBooksSetting(),
  ]);
  const vatOn = settings.vat_registered;
  return (
    <ActionForm action={saveExpense} className="max-w-2xl space-y-4">
      {expense && <input type="hidden" name="id" value={expense.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextInput
          name="spent_on"
          label="Date"
          type="date"
          required
          defaultValue={expense?.spent_on ?? londonDate(new Date().toISOString())}
        />
        <TextInput name="supplier" label="Supplier" required defaultValue={expense?.supplier} />
      </div>
      <TextInput
        name="description"
        label="What it was for"
        required
        defaultValue={expense?.description}
      />
      <Select
        name="category_id"
        label="Category"
        blank="Choose a category"
        required
        options={categories.map((c) => ({ value: c.id, label: c.name }))}
        defaultValue={expense?.category_id ?? ''}
      />
      <div className={`grid gap-4 ${vatOn ? 'sm:grid-cols-2' : ''}`}>
        <TextInput
          name="net"
          label={vatOn ? 'Amount before VAT (£)' : 'Amount (£)'}
          required
          inputMode="decimal"
          defaultValue={expense ? (vatOn ? expense.net : expense.net + expense.vat) : undefined}
          hint={vatOn ? undefined : 'The full amount paid, as the company is not VAT registered'}
        />
        {vatOn && (
          <TextInput
            name="vat"
            label="VAT (£)"
            inputMode="decimal"
            defaultValue={expense?.vat ?? 0}
            hint="From the receipt; 0 if none"
          />
        )}
      </div>
      <Select
        name="paid_by"
        label="Paid by"
        options={PAID_BY.map((p) => ({ value: p, label: label(p) }))}
        defaultValue={expense?.paid_by ?? 'company'}
      />
      <Select
        name="engagement_id"
        label="Engagement"
        blank="Not for a particular client"
        options={engagements}
        defaultValue={expense?.engagement_id ?? ''}
      />
      <Checkbox
        name="rechargeable"
        label="Recharge this to the client"
        defaultChecked={expense?.rechargeable ?? false}
        hint="A reminder to add it to their next invoice"
      />
      <TextInput
        name="receipt_url"
        label="Receipt link"
        type="url"
        defaultValue={expense?.receipt_url}
        hint="A link to the receipt in your files (receipt uploads come later)"
      />
      <SubmitButton>{expense ? 'Save changes' : 'Add expense'}</SubmitButton>
    </ActionForm>
  );
}
