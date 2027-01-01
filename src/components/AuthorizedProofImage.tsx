'use client';

import { useEffect, useRef, useState } from 'react';
import { createProofSignedUrl } from '@/lib/proof-storage';

type ProofImageState = {
  value: string;
  token: number;
  signedUrl: string;
  failed: boolean;
};

export default function AuthorizedProofImage({
  value,
  onZoom,
  label
}: {
  value: string;
  onZoom: (url: string) => void;
  label: string;
}) {
  const [proofState, setProofState] = useState<ProofImageState>({
    value: '',
    token: -1,
    signedUrl: '',
    failed: false
  });
  const [refreshToken, setRefreshToken] = useState(0);
  const retried = useRef(false);
  const lastValue = useRef(value);

  useEffect(() => {
    if (lastValue.current !== value) {
      lastValue.current = value;
      retried.current = false;
    }

    let active = true;
    void createProofSignedUrl(value)
      .then((url) => {
        if (active) setProofState({ value, token: refreshToken, signedUrl: url, failed: false });
      })
      .catch((error) => {
        console.error('[proof-image] signed URL failed:', error);
        if (active) setProofState({ value, token: refreshToken, signedUrl: '', failed: true });
      });

    return () => {
      active = false;
    };
  }, [value, refreshToken]);

  if (!value) return null;

  const stateIsCurrent = proofState.value === value && proofState.token === refreshToken;
  const signedUrl = stateIsCurrent ? proofState.signedUrl : '';
  const failed = stateIsCurrent && proofState.failed;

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
            setProofState({ value, token: refreshToken, signedUrl: '', failed: true });
          }
        }}
        className="h-36 w-full max-w-[240px] cursor-zoom-in object-cover transition duration-200 group-hover:scale-[1.03]"
      />
      <span className="block px-3 py-2 text-[10px] font-bold text-[var(--al-muted)]">{label}</span>
    </button>
  );
}
