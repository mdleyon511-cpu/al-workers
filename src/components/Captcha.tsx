'use client';
import { useEffect, useState } from 'react';

export default function Captcha({ onValid }: { onValid: (v: boolean) => void }) {
  const [a, setA] = useState(0);
  const [b, setB] = useState(0);
  const [ans, setAns] = useState('');

  function reset() {
    setA(1 + Math.floor(Math.random() * 9));
    setB(1 + Math.floor(Math.random() * 9));
    setAns('');
  }

  useEffect(() => { reset(); }, []);
  useEffect(() => { onValid(Number(ans) === a + b && ans !== ''); }, [ans, a, b]);

  return (
    <div className="flex items-center gap-3">
      <span className="rounded-lg bg-yellow-100 px-3 py-2 font-mono text-lg font-bold text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200">
        {a} + {b} = ?
      </span>
      <input
        value={ans}
        onChange={(e) => setAns(e.target.value)}
        inputMode="numeric"
        placeholder="উত্তর লিখুন"
        className="w-32 rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700"
      />
      <button type="button" onClick={reset} className="text-sm text-blue-600 dark:text-blue-400">↻</button>
    </div>
  );
}
