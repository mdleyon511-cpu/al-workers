'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export default function Rules() {
  const [rules, setRules] = useState('');

  useEffect(() => {
    createClient().from('settings').select('value').eq('key', 'rules').single()
      .then(({ data }) => setRules(data?.value || ''));
  }, []);

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-4 text-2xl font-bold">📖 Guide & Rules</h1>
      <div className="whitespace-pre-wrap rounded-xl border border-gray-200 p-5 leading-relaxed dark:border-gray-800">
        {rules || 'এখনো কোনো নিয়ম যোগ করা হয়নি।'}
      </div>
      <p className="mt-3 text-sm text-gray-500">⚠️ নিয়ম না মানলে অ্যাডমিন আপনার অ্যাকাউন্ট Restrict বা Suspend করতে পারে।</p>
    </div>
  );
}
