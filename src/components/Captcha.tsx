'use client';

import { useEffect, useState } from 'react';
import { useLang } from '@/lib/i18n';

export default function Captcha({ onValid }: { onValid: (value: boolean) => void }) {
  const [a, setA] = useState(0);
  const [b, setB] = useState(0);
  const [answer, setAnswer] = useState('');
  const { t } = useLang();

  function reset() {
    setA(1 + Math.floor(Math.random() * 9));
    setB(1 + Math.floor(Math.random() * 9));
    setAnswer('');
  }

  useEffect(() => {
    reset();
  }, []);

  useEffect(() => {
    onValid(Number(answer) === a + b && answer !== '');
  }, [answer, a, b, onValid]);

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <span className="inline-flex min-h-11 items-center rounded-lg border border-blue-100 bg-blue-50 px-4 font-mono text-lg font-extrabold tracking-wider text-blue-800 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-200"
        aria-label={t('mathVerification')}>
        {a} + {b} = ?
      </span>
      <label className="sr-only" htmlFor="signup-captcha">{t('mathAnswer')}</label>
      <input
        id="signup-captcha"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={answer}
        onChange={(event) => setAnswer(event.target.value.replace(/[^0-9]/g, '').slice(0, 2))}
        placeholder={t('mathAnswer')}
        className="al-field min-h-11 w-28"
      />
      <button type="button" onClick={reset} title={t('refreshCaptcha')} aria-label={t('refreshCaptcha')}
        className="al-icon-button h-11 w-11 text-lg text-[var(--al-muted)]">
        ↻
      </button>
    </div>
  );
}
