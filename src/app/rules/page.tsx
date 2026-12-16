'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import AutoTranslate from '@/components/AutoTranslate';
import { SkeletonPage } from '@/components/Skeleton';

export default function Rules() {
  const [rules, setRules] = useState('');
  const [loading, setLoading] = useState(true);
  const { t } = useLang();

  useEffect(() => {
    (async () => {
      try {
        const { data, error } = await createClient()
          .from('settings')
          .select('value')
          .eq('key', 'rules')
          .maybeSingle();
        if (error) throw error;
        setRules(data?.value || 'No rules have been added yet.');
      } catch (e) {
        console.error(e);
        setRules('No rules have been added yet.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <SkeletonPage />;

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-4 text-2xl font-bold">📖 Guide & {t('rules')}</h1>
      <div className="whitespace-pre-wrap rounded-xl border border-gray-200 bg-white p-5 leading-relaxed shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <AutoTranslate text={rules} />
      </div>
      <p className="mt-3 text-sm text-gray-500">⚠️ Breaking the rules may get your account restricted or suspended by admin.</p>
    </div>
  );
}
