'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { TASK_FEE_PERCENT } from '@/lib/constants';

export default function PostTask() {
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [link, setLink] = useState('');
  const [price, setPrice] = useState('');
  const [workers, setWorkers] = useState('1');
  const [shot, setShot] = useState(false);
  const [textProof, setTextProof] = useState(true);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  const total = (Number(price) || 0) * (Number(workers) || 0);
  const fee = total * (TASK_FEE_PERCENT / 100);
  const grand = total + fee;

  async function post(e: any) {
    e.preventDefault();
    setMsg('');
    if (!shot && !textProof) { setMsg('❌ অন্তত এক ধরনের প্রমাণ সিলেক্ট করুন'); return; }
    if (total <= 0) { setMsg('❌ প্রাইস ও সংখ্যা ঠিকভাবে দিন'); return; }
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.rpc('post_task', {
      p_title: title, p_details: details, p_link: link,
      p_price: Number(price), p_workers: Number(workers),
      p_proof_screenshot: shot, p_proof_text: textProof
    });
    setBusy(false);
    if (error) { setMsg('❌ ' + error.message); return; }
    setMsg('✅ টাস্ক লঞ্চ হয়েছে! ' + grand.toFixed(2) + ' USDT ব্যালেন্স থেকে কাটা হয়েছে।');
    setTimeout(() => router.push('/my-task'), 1500);
  }

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-4 text-2xl font-bold">📤 Post Task (টাস্ক দাও)</h1>
      <form onSubmit={post} className="space-y-3 rounded-xl border border-gray-200 p-5 dark:border-gray-800">
        <input required placeholder="টাস্কের টাইটেল (Title)" value={title} onChange={(e) => setTitle(e.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        <textarea required placeholder="বিস্তারিত: কীভাবে কাজটা করতে হবে, কী কী করতে হবে" value={details} onChange={(e) => setDetails(e.target.value)} rows={4}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        <input required placeholder="লিংক: কোথায় গিয়ে কী করতে হবে" value={link} onChange={(e) => setLink(e.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-sm text-gray-500">প্রতি কাজের দাম (USDT)</label>
            <input required type="number" step="0.01" min="0.01" placeholder="যেমন: 0.5" value={price} onChange={(e) => setPrice(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
          </div>
          <div>
            <label className="text-sm text-gray-500">কতজন কাজ করবে</label>
            <input required type="number" min="1" value={workers} onChange={(e) => setWorkers(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700" />
          </div>
        </div>

        <div className="rounded-lg bg-blue-50 p-3 text-sm dark:bg-blue-950">
          <p>মোট পেমেন্ট (দাম × সংখ্যা): <b>{total.toFixed(2)} USDT</b></p>
          <p>অ্যাডমিন ফি ({TASK_FEE_PERCENT}%): <b>{fee.toFixed(2)} USDT</b></p>
          <p className="text-base">সর্বমোট কাটা হবে: <b className="text-blue-600 dark:text-blue-400">{grand.toFixed(2)} USDT</b></p>
        </div>

        <fieldset className="rounded-lg border border-gray-300 p-3 dark:border-gray-700">
          <legend className="px-1 text-sm font-semibold">Proof (প্রমাণ) ধরন</legend>
          <label className="mr-4"><input type="checkbox" checked={shot} onChange={(e) => setShot(e.target.checked)} /> 📸 Screenshot</label>
          <label><input type="checkbox" checked={textProof} onChange={(e) => setTextProof(e.target.checked)} /> 📝 Text</label>
        </fieldset>

        {msg && <p className="text-sm font-semibold">{msg}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-blue-600 py-2.5 font-bold text-white disabled:opacity-50">
          {busy ? 'লোড হচ্ছে...' : 'Post Task'}
        </button>
      </form>
    </div>
  );
}
