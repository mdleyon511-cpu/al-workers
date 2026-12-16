'use client';

import { useSyncExternalStore } from 'react';
import { useLang } from '@/lib/i18n';

const AUTO_APPROVE_MS = 48 * 60 * 60 * 1000;
const clockListeners = new Set<() => void>();
let currentTime = 0;
let intervalId: number | null = null;

function getCurrentTime(): number {
  if (currentTime === 0) currentTime = Date.now();
  return currentTime;
}

function subscribeToClock(onChange: () => void) {
  clockListeners.add(onChange);

  if (intervalId === null) {
    currentTime = Date.now();
    intervalId = window.setInterval(() => {
      currentTime = Date.now();
      clockListeners.forEach((listener) => listener());
    }, 60_000);
  }

  return () => {
    clockListeners.delete(onChange);
    if (clockListeners.size === 0 && intervalId !== null) {
      window.clearInterval(intervalId);
      intervalId = null;
    }
  };
}

export default function AutoApproveBadge({ createdAt }: { createdAt: string }) {
  const now = useSyncExternalStore(subscribeToClock, getCurrentTime, () => 0);
  const { t } = useLang();

  if (now === 0) return null;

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

  const days = Math.floor(remainingMs / 86400000);
  const hours = Math.floor((remainingMs % 86400000) / 3600000);
  const minutes = Math.floor((remainingMs % 3600000) / 60000);

  return (
    <span className="inline-flex rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
      ⏱ {t('autoApprovesIn')} {days > 0 ? days + t('dayShort') + ' ' : ''}{hours}{t('hourShort')} {minutes}{t('minuteShort')}
    </span>
  );
}
