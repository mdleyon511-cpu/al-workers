'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { TASK_FEE_PERCENT } from '@/lib/constants';
import { ensureProfile, notifyBalanceChanged } from '@/lib/profile';
import ProofReview from '@/components/ProofReview';

export default function PostTask() {
  const [tab, setTab] = useState<'post' | 'proofs'>('post');
  const [postedSubs, setPostedSubs] = useState<any[]>([]);
  const [postedTasks, setPostedTasks] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [category, setCategory] = useState('other');
  const [links, setLinks] = useState([{ instruction: '', url: '' }]);
  const [price, setPrice] = useState('');
  const [workers, setWorkers] = useState('1');
  const [shot, setShot] = useState(false);
  const [shotInstruction, setShotInstruction] = useState('');
  const [textProof, setTextProof] = useState(true);
  const [textInstruction, setTextInstruction] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { t } = useLang();

  const total = (Number(price) || 0) * (Number(workers) || 0);
  const fee = total * (TASK_FEE_PERCENT / 100);
  const grand = total + fee;

  function updateLink(i: number, field: 'instruction' | 'url', value: string) {
    const next = [...links];
    next[i] = { ...next[i], [field]: value };
    setLinks(next);
  }

  async function loadPosted() {
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const p = await ensureProfile(supabase, user);
      if (!p) return;
      const { data: myTasks } = await supabase.from('tasks')
        .select('id, title, price, workers, filled, status, created_at')
        .eq('poster', p.id)
        .order('created_at', { ascending: false });
      const taskList = myTasks || [];
      setPostedTasks(taskList);
      const ids = taskList.map((x) => x.id);
      if (ids.length === 0) { setPostedSubs([]); return; }
      const { data: posted } = await supabase
        .from('submissions')
        .select('*, tasks(title, price, status), profiles!submissions_worker_fkey(username)')
        .in('task_id', ids)
        .order('created_at', { ascending: false });
      setPostedSubs(posted || []);
    } catch (e) { console.error(e); }
  }

  async function post(e: any) {
    e.preventDefault();
    setMsg('');
    const validLinks = links.filter((l) => l.url.trim() !== '');
    if (validLinks.length === 0) { setMsg('Add at least one link.'); return; }
    if (!shot && !textProof) { setMsg('Select at least one proof type.'); return; }
    if (shot && !shotInstruction.trim()) { setMsg('Describe what screenshot is required.'); return; }
    if (textProof && !textInstruction.trim()) { setMsg('Describe what text proof is required.'); return; }
    if (total <= 0) { setMsg('Enter a valid price and worker count.'); return; }
    setBusy(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('post_task', {
        p_title: title, p_details: details, p_links: validLinks,
        p_price: Number(price), p_workers: Number(workers),
        p_proof_screenshot: shot, p_proof_text: textProof,
        p_proof_screenshot_instruction: shot ? shotInstruction : '',
        p_proof_text_instruction: textProof ? textInstruction : '',
        p_category: category || 'other'
      });
      if (error) { setMsg('❌ ' + error.message); return; }
      notifyBalanceChanged();
      setMsg('✅ Task launched! ' + grand.toFixed(2) + ' USDT deducted from your balance.');
      loadPosted();
      setTimeout(() => router.push('/my-task'), 1500);
    } catch (e: any) {
      setMsg('❌ ' + (e?.message || 'Error'));
    } finally { setBusy(false); }
  }

  const input = 'w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700';

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-4 text-2xl font-bold">📤 {t('postTask')}</h1>
      <div className="mb-4 flex flex-wrap gap-2">
        <button onClick={() => setTab('post')}
          className={'rounded-lg px-4 py-2 text-sm font-semibold transition ' + (tab === 'post' ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white' : 'border border-gray-300 dark:border-gray-700')}>
          📤 {t('postTask')}
        </button>
        <button onClick={() => { setTab('proofs'); loadPosted(); }}
          className={'rounded-lg px-4 py-2 text-sm font-semibold transition ' + (tab === 'proofs' ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white' : 'border border-gray-300 dark:border-gray-700')}>
          📋 {t('postedTasks')}
        </button>
      </div>

      {tab === 'proofs' && <ProofReview tasks={postedTasks} subs={postedSubs} onChanged={loadPosted} />}

      {tab === 'post' && (
      <form onSubmit={post} className="space-y-3 rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <input required placeholder={t('title')} value={title} onChange={(e) => setTitle(e.target.value)} className={input} />
        <textarea required placeholder={t('details')} value={details} onChange={(e) => setDetails(e.target.value)} rows={4} className={input} />
        <label className="block space-y-1 text-sm font-semibold">
          <span>{t('category')}</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={input}>
            <option value="youtube">{t('categoryYoutube')}</option>
            <option value="facebook">{t('categoryFacebook')}</option>
            <option value="telegram">{t('categoryTelegram')}</option>
            <option value="website_visit">{t('categoryWebsiteVisit')}</option>
            <option value="app_install">{t('categoryAppInstall')}</option>
            <option value="social_media">{t('categorySocialMedia')}</option>
            <option value="other">{t('categoryOther')}</option>
          </select>
        </label>

        <div className="space-y-3 rounded-lg border border-gray-200 p-3 dark:border-gray-800">
          <p className="text-sm font-semibold">🔗 {t('links')}</p>
          {links.map((l, i) => (
            <div key={i} className="space-y-2 rounded-lg bg-gray-50 p-3 dark:bg-gray-800">
              <input placeholder={t('linkInstruction')} value={l.instruction} onChange={(e) => updateLink(i, 'instruction', e.target.value)} className={input} />
              <input required placeholder={t('linkUrl')} value={l.url} onChange={(e) => updateLink(i, 'url', e.target.value)} className={input} />
              {links.length > 1 && (
                <button type="button" onClick={() => setLinks(links.filter((_, j) => j !== i))}
                  className="text-sm font-semibold text-red-600">✕ Remove link</button>
              )}
            </div>
          ))}
          <button type="button" onClick={() => setLinks([...links, { instruction: '', url: '' }])}
            className="rounded-lg bg-blue-50 px-3 py-1.5 text-sm font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
            {t('addAnotherLink')}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-sm text-gray-500">{t('price')}</label>
            <input required type="number" step="0.01" min="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className={input} />
          </div>
          <div>
            <label className="text-sm text-gray-500">{t('workers')}</label>
            <input required type="number" min="1" value={workers} onChange={(e) => setWorkers(e.target.value)} className={input} />
          </div>
        </div>

        <div className="rounded-lg bg-blue-50 p-3 text-sm dark:bg-blue-950">
          <p>{t('totalPayment')}: <b>{total.toFixed(2)} USDT</b></p>
          <p>{t('adminFee')}: <b>{fee.toFixed(2)} USDT</b></p>
          <p className="text-base">{t('grandTotal')}: <b className="text-blue-600 dark:text-blue-400">{grand.toFixed(2)} USDT</b></p>
        </div>

        <fieldset className="space-y-3 rounded-lg border border-gray-300 p-3 dark:border-gray-700">
          <legend className="px-1 text-sm font-semibold">{t('proofType')}</legend>
          <label className="flex items-center gap-2 font-semibold">
            <input type="checkbox" checked={shot} onChange={(e) => setShot(e.target.checked)} /> 📸 {t('screenshot')}
          </label>
          {shot && <input placeholder={t('screenshotInstruction')} value={shotInstruction} onChange={(e) => setShotInstruction(e.target.value)} className={input} />}
          <label className="flex items-center gap-2 font-semibold">
            <input type="checkbox" checked={textProof} onChange={(e) => setTextProof(e.target.checked)} /> 📝 {t('text')}
          </label>
          {textProof && <input placeholder={t('textInstruction')} value={textInstruction} onChange={(e) => setTextInstruction(e.target.value)} className={input} />}
        </fieldset>

        {msg && <p className="text-sm font-semibold">{msg}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 py-2.5 font-bold text-white disabled:opacity-50">
          {busy ? t('loading') : t('postTask')}
        </button>
      </form>
      )}
    </div>
  );
}
