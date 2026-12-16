'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useLang } from '@/lib/i18n';

type Puzzle = { a: number; b: number };

const SERVER_PUZZLE: Puzzle = { a: 2, b: 3 };
let clientPuzzle: Puzzle | null = null;
const puzzleListeners = new Set<() => void>();

function createPuzzle(): Puzzle {
  return {
    a: 1 + Math.floor(Math.random() * 9),
    b: 1 + Math.floor(Math.random() * 9)
  };
}

function getPuzzleSnapshot(): Puzzle {
  if (!clientPuzzle) clientPuzzle = createPuzzle();
  return clientPuzzle;
}

function getServerPuzzleSnapshot(): Puzzle {
  return SERVER_PUZZLE;
}

function subscribeToPuzzle(onChange: () => void) {
  puzzleListeners.add(onChange);
  return () => puzzleListeners.delete(onChange);
}

function refreshPuzzle() {
  clientPuzzle = createPuzzle();
  puzzleListeners.forEach((listener) => listener());
}

export default function Captcha({ onValid }: { onValid: (value: boolean) => void }) {
  const { a, b } = useSyncExternalStore(
    subscribeToPuzzle,
    getPuzzleSnapshot,
    getServerPuzzleSnapshot
  );
  const [answer, setAnswer] = useState('');
  const { t } = useLang();

  function reset() {
    refreshPuzzle();
    setAnswer('');
  }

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
