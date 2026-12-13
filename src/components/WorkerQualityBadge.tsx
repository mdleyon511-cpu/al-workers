'use client';

import { useLang } from '@/lib/i18n';

export default function WorkerQualityBadge({ verified }: { verified: boolean }) {
  const { t } = useLang();
  if (!verified) return null;
  return (
    <span className="inline-flex items-center rounded-full bg-violet-100 px-2.5 py-1 text-xs font-bold text-violet-700 dark:bg-violet-900 dark:text-violet-200">
      ✓ {t('verifiedPro')}
    </span>
  );
}
