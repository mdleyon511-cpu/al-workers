'use client';

import { useEffect, useState } from 'react';
import { useLang } from '@/lib/i18n';

const AUTO_APPROVE_MS = 48 * 60 * 60 * 1000;

export default function AutoApproveBadge({ createdAt }: { createdAt: string }) {
  const [now, setNow] = useState<number | null>(null);
  const { t } = useLang();

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  if (now === null) return null;

  const createdAtMs = new Date(createdAt).getTime();
  if (!Number.isFinite(createdAtMs)) return null;

  const remainingMs = Math.max(0, createdAtMs + AUTO_APPROVE_MS - now);
  if (remainingMs === 0) {
    return (
      <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">
        ⏱ {t('autoApprovalDue')}
      </span>
    );
  }

  const totalMinutes = Math.ceil(remainingMs / 60_000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const remainingLabel = days > 0
    ? days + t('dayShort') + ' ' + hours + t('hourShort')
    : hours > 0
      ? hours + t('hourShort') + ' ' + minutes + t('minuteShort')
      : minutes + t('minuteShort');

  return (
    <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">
      ⏱ {t('autoApprovesIn')} {remainingLabel}
    </span>
  );
}
