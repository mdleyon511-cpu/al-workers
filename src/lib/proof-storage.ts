import { createClient } from '@/lib/supabase/client';

export function getProofObjectPath(value: string | null | undefined): string | null {
  const input = String(value || '').trim();
  if (!input) return null;

  let path = input;
  if (/^https?:\/\//i.test(input)) {
    try {
      const url = new URL(input);
      const marker = '/storage/v1/object/';
      const markerIndex = url.pathname.indexOf(marker);
      if (markerIndex < 0) return null;

      const parts = url.pathname.slice(markerIndex + marker.length).split('/');
      const visibility = parts.shift();
      const bucket = parts.shift();
      if (!['public', 'sign', 'authenticated'].includes(visibility || '') || bucket !== 'proofs') return null;
      path = parts.join('/');
    } catch {
      return null;
    }
  } else {
    path = input.replace(/^\/+/, '');
  }

  try {
    path = path.split('/').map((segment) => decodeURIComponent(segment)).join('/');
  } catch {
    return null;
  }

  const segments = path.split('/');
  if (
    segments.length < 2 ||
    segments.some((segment) => !segment || segment === '.' || segment === '..' || segment.includes('\\'))
  ) {
    return null;
  }

  return path;
}

export async function createProofSignedUrl(value: string): Promise<string> {
  const path = getProofObjectPath(value);
  if (!path) throw new Error('Invalid screenshot object path.');

  const supabase = createClient();
  const { data, error } = await supabase.storage.from('proofs').createSignedUrl(path, 300);
  if (error) throw error;
  if (!data?.signedUrl) throw new Error('Could not create screenshot preview URL.');
  return data.signedUrl;
}
