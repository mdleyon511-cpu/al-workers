'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

const FIELDS = [
  { key: 'referral_task_percent', label: 'Task commission (%)', max: 20 },
  { key: 'referral_deposit_percent', label: 'First deposit commission (%)', max: 20 },
  { key: 'referral_deposit_cap', label: 'Deposit cap per friend (USDT)', max: 100 },
];

export default function AdminReferralSettings() {
  const [values, setValues] = useState<string[] | null>(null);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data, error } = await createClient().from('settings').select('key, value').in('key', FIELDS.map((f) => f.key));
      if (error) return setMessage(error.message);
      setValues(FIELDS.map((f) => data?.find((row) => row.key === f.key)?.value ?? ''));
    })();
  }, []);

  async function save() {
    if (!values) return;
    if (values.some((v, i) => v.trim() === '' || !(Number(v) >= 0 && Number(v) <= FIELDS[i].max))) {
      return setMessage('Enter rates from 0 to 20 and a cap from 0 to 100.');
    }
    if (!window.confirm('Save new referral rates? They apply to future approvals only.')) return;
    setSaving(true);
    const { error } = await createClient().rpc('admin_set_referral_settings', {
      p_task: Number(values[0]), p_deposit: Number(values[1]), p_cap: Number(values[2]),
    });
    setSaving(false);
    setMessage(error ? error.message : 'Saved.');
  }

  return (
    <div className="al-card p-5">
      <h3 className="text-base font-extrabold">Commission settings</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {FIELDS.map((field, i) => (
          <label key={field.key} className="text-xs font-bold text-[var(--al-muted)]">
            {field.label}
            <input type="number" min={0} max={field.max} step="0.1" disabled={!values} value={values?.[i] ?? ''}
              onChange={(e) => setValues((old) => old && old.map((v, n) => (n === i ? e.target.value : v)))}
              className="al-field mt-1 min-h-11 text-sm" />
          </label>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button type="button" onClick={save} disabled={!values || saving} className="al-control al-control-primary">{saving ? 'Saving…' : 'Save rates'}</button>
        <p aria-live="polite" className="text-xs text-[var(--al-muted)]">{message}</p>
      </div>
    </div>
  );
}
