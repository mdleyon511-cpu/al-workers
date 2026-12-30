'use client';

import { useEffect, useRef, useState } from 'react';
import { createProofSignedUrl } from '@/lib/proof-storage';

export default function AuthorizedProofImage({
  value,
  onZoom,
  label
}: {
  value: string;
  onZoom: (url: string) => void;
  label: string;
}) {
  const [signedUrl, setSignedUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const retried = useRef(false);
  const lastValue = useRef(value);

  useEffect(() => {
    if (lastValue.current !== value) {
      lastValue.current = value;
      retried.current = false;
    }

    let active = true;
    setSignedUrl('');
    setFailed(false);

    void createProofSignedUrl(value)
      .then((url) => {
        if (active) setSignedUrl(url);
      })
      .catch((error) => {
        console.error('[proof-image] signed URL failed:', error);
        if (active) setFailed(true);
      });

    return () => {
      active = false;
    };
  }, [value, refreshToken]);

  if (!value) return null;

  if (failed) {
    return (
      <p role="status" className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3 text-xs text-[var(--al-muted)]">
        Screenshot preview unavailable.
      </p>
    );
  }

  if (!signedUrl) {
    return (
      <p role="status" className="rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] p-3 text-xs text-[var(--al-muted)]">
        Loading screenshot…
      </p>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onZoom(signedUrl)}
      className="group block overflow-hidden rounded-xl border border-[var(--al-border)] bg-[var(--al-surface-soft)] text-left"
    >
      <img
        src={signedUrl}
        alt="Screenshot proof"
        onError={() => {
          if (!retried.current) {
            retried.current = true;
            setRefreshToken((current) => current + 1);
          } else {
            setFailed(true);
          }
        }}
        className="h-36 w-full max-w-[240px] cursor-zoom-in object-cover transition duration-200 group-hover:scale-[1.03]"
      />
      <span className="block px-3 py-2 text-[10px] font-bold text-[var(--al-muted)]">{label}</span>
    </button>
  );
}
