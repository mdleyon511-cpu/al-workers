'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export default function Profile() {
  const [p, setP] = useState<any>(null);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from('profiles').select('*').eq('id', user.id).single();
      setP(data);
    })();
  }, []);

  async function save(e: any) {
    e.preventDefault();
    setMsg('');
    const supabase = createClient();
    const { error } = await supabase.from('profiles').update({
      name: p.name, username: p.username, country: p.country, city: p.city,
      occupation: p.occupation, main_device: p.main_device, language: p.language
    }).eq('id', p.id);
    if (error) { setMsg('❌ ' + error.message); return; }
    setMsg('✅ প্রোফাইল সেভ হয়েছে!');
  }

  if (!p) return <p>লোড হচ্ছে...</p>;

  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-4 text-2xl font-bold">👤 Profile</h1>
      <form onSubmit={save} className="space-y-3 rounded-xl border border-gray-200 p-5 dark:border-gray-800">
        <div>
          <label className="text-sm text-gray-500">Email (পরিবর্তন করা যাবে না)</label>
          <input disabled value={p.email} className="w-full rounded-lg border border-gray-200 bg-gray-100 px-3 py-2 text-gray-500 dark:border-gray-800 dark:bg-gray-800" />
        </div>
        <input placeholder="পুরো নাম" value={p.name || ''} onChange={(e) => setP({ ...p, name: e.target.value })}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        <input placeholder="Username (ইউনিক)" value={p.username || ''} onChange={(e) => setP({ ...p, username: e.target.value })}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        <div className="grid grid-cols-2 gap-3">
          <input placeholder="Country" value={p.country || ''} onChange={(e) => setP({ ...p, country: e.target.value })}
            className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
          <input placeholder="City" value={p.city || ''} onChange={(e) => setP({ ...p, city: e.target.value })}
            className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        </div>
        <input placeholder="Occupation (পেশা)" value={p.occupation || ''} onChange={(e) => setP({ ...p, occupation: e.target.value })}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        <select value={p.main_device || ''} onChange={(e) => setP({ ...p, main_device: e.target.value })}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700">
          <option value="">Main Device সিলেক্ট করুন</option>
          <option value="Android">Android</option>
          <option value="iPhone">iPhone</option>
          <option value="Laptop">Laptop</option>
          <option value="Desktop">Desktop</option>
        </select>
        <input placeholder="Language (যেমন: Bangla, English)" value={p.language || ''} onChange={(e) => setP({ ...p, language: e.target.value })}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        <div className="rounded-lg bg-gray-100 p-3 text-sm dark:bg-gray-800">
          🎁 আপনার রেফারেল কোড: <b className="font-mono">{p.referral_code}</b>
        </div>
        {msg && <p className="text-sm font-semibold">{msg}</p>}
        <button className="w-full rounded-lg bg-blue-600 py-2.5 font-bold text-white">Save Profile</button>
      </form>
    </div>
  );
}
