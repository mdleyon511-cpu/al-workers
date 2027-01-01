'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { TASK_FEE_PERCENT } from '@/lib/constants';
import { notifyBalanceChanged } from '@/lib/profile';
import { DEFAULT_TASK_CATEGORY_IDS, loadTaskCategoryIds } from '@/lib/task-categories';

type CampaignLink = { instruction: string; url: string };
type WizardStep = 1 | 2 | 3;

const MIN_TASK_REWARD = 0.02;

function Icon({ path, className = 'h-5 w-5' }: { path: string; className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d={path} /></svg>;
}

export default function PostTask() {
  const [step, setStep] = useState<WizardStep>(1);
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [category, setCategory] = useState('other');
  const [activeCategoryIds, setActiveCategoryIds] = useState<string[]>([...DEFAULT_TASK_CATEGORY_IDS]);
  const [links, setLinks] = useState<CampaignLink[]>([{ instruction: '', url: '' }]);
  const [price, setPrice] = useState('');
  const [workers, setWorkers] = useState('1');
  const [shot, setShot] = useState(false);
  const [shotInstruction, setShotInstruction] = useState('');
  const [textProof, setTextProof] = useState(true);
  const [textInstruction, setTextInstruction] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { t } = useLang();

  useEffect(() => {
    let active = true;
    void loadTaskCategoryIds(createClient()).then((ids) => {
      if (active) {
        setActiveCategoryIds(ids);
        setCategory((current) => ids.includes(current) ? current : 'other');
      }
    });
    return () => { active = false; };
  }, []);


  const total = (Number(price) || 0) * (Number(workers) || 0);
  const fee = total * (TASK_FEE_PERCENT / 100);
  const grand = total + fee;
  const input = 'al-field min-h-11 text-sm';
  const categoryLabels: Record<string, string> = {
    youtube: 'categoryYoutube', facebook: 'categoryFacebook', telegram: 'categoryTelegram',
    website_visit: 'categoryWebsiteVisit', app_install: 'categoryAppInstall',
    social_media: 'categorySocialMedia', other: 'categoryOther'
  };

  function updateLink(index: number, field: 'instruction' | 'url', value: string) {
    setLinks((current) => current.map((item, i) => i === index ? { ...item, [field]: value } : item));
  }

  function validateStep(target: WizardStep) {
    if (target === 1) {
      if (title.trim().length < 3 || title.trim().length > 120) return t('campaignDetailsRequired');
      if (details.trim().length < 10) return t('campaignDetailsRequired');
      const activeLinks = links.filter((item) => item.url.trim());
      if (!activeLinks.length) return t('campaignLinkRequired');
      for (const item of activeLinks) {
        try {
          const parsed = new URL(item.url.trim());
          if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return t('campaignLinkInvalid');
        } catch {
          return t('campaignLinkInvalid');
        }
      }
    }

    if (target === 2) {
      const amount = Number(price);
      const count = Number(workers);
      if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(count) || !Number.isInteger(count) || count < 1 || count > 2147483647) return t('campaignBudgetInvalid');
      if (amount < MIN_TASK_REWARD) return t('minimumTaskRewardError');
      if (!Number.isFinite(total) || total <= 0) return t('campaignBudgetInvalid');
      if (!shot && !textProof) return t('campaignProofRequired');
      if (shot && !shotInstruction.trim()) return t('campaignShotInstructionRequired');
      if (textProof && !textInstruction.trim()) return t('campaignTextInstructionRequired');
    }

    return '';
  }

  function goNext() {
    setMessage('');
    const error = validateStep(step);
    if (error) {
      setMessage(error);
      return;
    }
    setStep((current) => Math.min(3, current + 1) as WizardStep);
  }

  function goBack() {
    setMessage('');
    setStep((current) => Math.max(1, current - 1) as WizardStep);
  }

  async function launch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step !== 3) {
      goNext();
      return;
    }
    setMessage('');
    const detailError = validateStep(1);
    const budgetError = validateStep(2);
    if (detailError || budgetError) {
      setMessage(detailError || budgetError);
      setStep(detailError ? 1 : 2);
      return;
    }

    if (!window.confirm(t('campaignLaunchConfirmation') + '\n\n' + t('campaignTotalCharge') + ': ' + grand.toFixed(2) + ' USDT')) return;

    setBusy(true);
    try {
      const validLinks = links.filter((item) => item.url.trim()).map((item) => ({
        instruction: item.instruction.trim(),
        url: item.url.trim()
      }));
      const response = await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          details: details.trim(),
          links: validLinks,
          price: Number(price),
          workers: Number(workers),
          proofScreenshot: shot,
          proofText: textProof,
          proofScreenshotInstruction: shot ? shotInstruction.trim() : '',
          proofTextInstruction: textProof ? textInstruction.trim() : '',
          category: category || 'other'
        })
      });
      const result = await response.json().catch(() => ({})) as { campaignId?: unknown; error?: unknown };
      if (!response.ok) {
        setMessage('❌ ' + (typeof result.error === 'string' ? result.error : t('requestFailed')));
        return;
      }
      notifyBalanceChanged();
      const campaignId = typeof result.campaignId === 'string' ? result.campaignId : '';
      router.push(campaignId ? '/advertiser?created=1' : '/advertiser');
    } catch (error: any) {
      console.error('[post-task] launch failed:', error);
      setMessage('❌ ' + (error?.message || t('requestFailed')));
    } finally {
      setBusy(false);
    }
  }

  const stepItems = [
    { value: 1 as WizardStep, title: t('campaignStepDetails'), note: t('campaignStepOneHelp') },
    { value: 2 as WizardStep, title: t('campaignStepBudget'), note: t('campaignStepTwoHelp') },
    { value: 3 as WizardStep, title: t('campaignStepReview'), note: t('campaignStepThreeHelp') }
  ];

  return (
    <div className="al-enter mx-auto max-w-4xl space-y-6 pb-8">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="al-page-eyebrow">{t('advertiserWorkspace')}</p>
          <h1 className="al-page-title mt-1">{t('campaignWizardTitle')}</h1>
          <p className="al-page-description max-w-2xl">{t('campaignWizardDescription')}</p>
        </div>
        <Link href="/advertiser" className="al-control min-h-10 rounded-xl px-4 text-xs">{t('viewCampaigns')} →</Link>
      </section>

      <div className="grid gap-2 sm:grid-cols-3">
        {stepItems.map((item) => (
          <button key={item.value} type="button" disabled={item.value > step} onClick={() => { setMessage(''); setStep(item.value); }}
            className={'rounded-2xl border p-3 text-left transition disabled:cursor-default ' + (step === item.value
              ? 'border-blue-500 bg-blue-50 dark:border-blue-700 dark:bg-blue-950/40'
              : item.value < step
                ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/25'
                : 'border-[var(--al-border)] bg-[var(--al-surface)]')}>
            <span className="flex items-center gap-2">
              <span className={'flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold ' + (item.value < step ? 'bg-emerald-600 text-white' : step === item.value ? 'bg-blue-600 text-white' : 'bg-[var(--al-surface-soft)] text-[var(--al-muted)]')}>{item.value < step ? '✓' : item.value}</span>
              <span className="text-sm font-extrabold">{item.title}</span>
            </span>
            <span className="mt-2 block text-[11px] leading-5 text-[var(--al-muted)]">{item.note}</span>
          </button>
        ))}
      </div>

      <form onSubmit={launch} className="space-y-5">
        {step === 1 && (
          <section className="al-card space-y-5 p-5 sm:p-7">
            <div><p className="al-page-eyebrow">{t('campaignBasics')}</p><h2 className="mt-1 text-xl font-extrabold">{t('campaignStepDetails')}</h2><p className="mt-1 text-sm text-[var(--al-muted)]">{t('campaignStepOneHelp')}</p></div>
            <label className="block space-y-2 text-sm font-bold"><span>{t('title')}</span><input required minLength={3} maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t('campaignTitlePlaceholder')} className={input} /></label>
            <label className="block space-y-2 text-sm font-bold"><span>{t('details')}</span><textarea required minLength={10} maxLength={5000} rows={6} value={details} onChange={(event) => setDetails(event.target.value)} placeholder={t('campaignDescriptionPlaceholder')} className="al-field min-h-32 resize-y text-sm" /><span className="block text-right text-[10px] font-medium text-[var(--al-muted)]">{details.length}/5000</span></label>
            <label className="block space-y-2 text-sm font-bold"><span>{t('category')}</span><select value={category} onChange={(event) => setCategory(event.target.value)} className={input}>
              {Object.entries(categoryLabels).filter(([value]) => activeCategoryIds.includes(value)).map(([value, labelKey]) => (
                <option key={value} value={value}>{t(labelKey)}</option>
              ))}
            </select></label>

            <div className="space-y-3 rounded-2xl border border-[var(--al-border)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-extrabold">{t('links')}</h3><p className="mt-1 text-xs text-[var(--al-muted)]">{t('campaignLinksHelp')}</p></div><span className="rounded-full bg-[var(--al-surface-soft)] px-2.5 py-1 text-[10px] font-bold">{links.length}</span></div>
              {links.map((item, index) => (
                <div key={index} className="space-y-3 rounded-xl bg-[var(--al-surface-soft)] p-3">
                  <div className="flex items-center justify-between gap-2"><span className="text-xs font-extrabold">{t('campaignLinkNumber')} {index + 1}</span>{links.length > 1 && <button type="button" onClick={() => setLinks((current) => current.filter((_, i) => i !== index))} className="text-xs font-bold text-rose-600">{t('removeLink')}</button>}</div>
                  <input value={item.url} onChange={(event) => updateLink(index, 'url', event.target.value)} placeholder={t('linkUrl')} type="url" className={input} />
                  <input value={item.instruction} onChange={(event) => updateLink(index, 'instruction', event.target.value)} placeholder={t('linkInstruction')} className={input} />
                </div>
              ))}
              <button type="button" onClick={() => setLinks((current) => [...current, { instruction: '', url: '' }])} className="al-control min-h-10 rounded-xl px-3 text-xs">+ {t('addAnotherLink')}</button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="al-card space-y-5 p-5 sm:p-7">
            <div><p className="al-page-eyebrow">{t('campaignBudget')}</p><h2 className="mt-1 text-xl font-extrabold">{t('campaignStepBudget')}</h2><p className="mt-1 text-sm text-[var(--al-muted)]">{t('campaignStepTwoHelp')}</p></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-2 text-sm font-bold"><span>{t('price')}</span><div className="relative"><input required type="number" min="0.02" step="0.001" value={price} onChange={(event) => setPrice(event.target.value)} className={input + ' pr-20'} /><span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-bold text-[var(--al-muted)]">USDT / task</span></div><span className="block text-[10px] font-medium leading-5 text-[var(--al-muted)]">{t('minimumTaskReward')}</span></label>
              <label className="block space-y-2 text-sm font-bold"><span>{t('workers')}</span><input required type="number" min="1" step="1" value={workers} onChange={(event) => setWorkers(event.target.value)} className={input} /></label>
            </div>

            <fieldset className="space-y-4 rounded-2xl border border-[var(--al-border)] p-4">
              <legend className="px-2 text-sm font-extrabold">{t('proofType')}</legend>
              <label className="flex items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={shot} onChange={(event) => setShot(event.target.checked)} className="h-4 w-4 rounded border-gray-300 text-blue-600" /><span>{t('screenshot')}</span></label>
              {shot && <label className="block space-y-2 text-xs font-bold"><span>{t('screenshotInstruction')}</span><input required value={shotInstruction} onChange={(event) => setShotInstruction(event.target.value)} placeholder={t('campaignScreenshotHelpPlaceholder')} className={input} /></label>}
              <label className="flex items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={textProof} onChange={(event) => setTextProof(event.target.checked)} className="h-4 w-4 rounded border-gray-300 text-blue-600" /><span>{t('text')}</span></label>
              {textProof && <label className="block space-y-2 text-xs font-bold"><span>{t('textInstruction')}</span><input required value={textInstruction} onChange={(event) => setTextInstruction(event.target.value)} placeholder={t('campaignTextHelpPlaceholder')} className={input} /></label>}
            </fieldset>

            <div className="rounded-2xl border border-blue-200 bg-blue-50/80 p-4 dark:border-blue-900 dark:bg-blue-950/35">
              <div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-extrabold">{t('campaignBudgetPreview')}</h3><p className="mt-1 text-xs leading-5 text-blue-800/80 dark:text-blue-200/80">{t('campaignBudgetHelp')}</p></div><Icon path="M12 8c-2.2 0-4 1-4 2.2s1.8 2.2 4 2.2 4 1 4 2.2-1.8 2.2-4 2.2m0-11v14m8-7a8 8 0 11-16 0 8 8 0 0116 0z" className="h-6 w-6 text-blue-700 dark:text-blue-300" /></div>
              <div className="mt-4 space-y-2 text-sm"><p className="flex justify-between gap-3"><span>{t('campaignRewardTotal')}</span><strong>{'$' + total.toFixed(2)} USDT</strong></p><p className="flex justify-between gap-3"><span>{t('campaignPlatformFee')}</span><strong>{'$' + fee.toFixed(2)} USDT</strong></p><p className="flex justify-between gap-3 border-t border-blue-200 pt-3 text-base dark:border-blue-900"><span className="font-extrabold">{t('campaignTotalCharge')}</span><strong className="text-blue-800 dark:text-blue-200">{'$' + grand.toFixed(2)} USDT</strong></p></div>
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="space-y-4">
            <div className="al-card p-5 sm:p-7">
              <p className="al-page-eyebrow">{t('campaignPreview')}</p><h2 className="mt-1 text-xl font-extrabold">{t('campaignStepReview')}</h2><p className="mt-1 text-sm text-[var(--al-muted)]">{t('campaignPreviewHelp')}</p>
              <div className="mt-5 rounded-2xl border border-[var(--al-border)] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2"><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">{t(categoryLabels[category] || 'categoryOther')}</span><span className="text-xs font-semibold text-[var(--al-muted)]">{workers} {t('campaignWorkerSlots')}</span></div>
                <h3 className="mt-4 text-lg font-extrabold">{title || t('campaignTitlePlaceholder')}</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--al-muted)]">{details || t('campaignDescriptionPlaceholder')}</p>
                <div className="mt-4 space-y-2">{links.filter((item) => item.url.trim()).map((item, index) => <div key={index} className="rounded-xl bg-[var(--al-surface-soft)] p-3"><p className="text-xs font-bold">{t('campaignLinkNumber')} {index + 1}</p><p className="mt-1 break-all text-xs text-blue-700 dark:text-blue-300">{item.url}</p>{item.instruction && <p className="mt-1 text-xs text-[var(--al-muted)]">{item.instruction}</p>}</div>)}</div>
                <div className="mt-4 border-t border-[var(--al-border)] pt-4"><h4 className="text-xs font-extrabold uppercase tracking-wide text-[var(--al-muted)]">{t('campaignProofRules')}</h4>{shot && <p className="mt-2 text-sm">📷 {shotInstruction}</p>}{textProof && <p className="mt-2 text-sm">✎ {textInstruction}</p>}</div>
              </div>
            </div>
            <div className="al-card p-5 sm:p-7">
              <h3 className="text-base font-extrabold">{t('campaignSpendingOverview')}</h3>
              <div className="mt-4 space-y-3 text-sm"><div className="flex justify-between gap-3"><span>{t('campaignRewardPerWorker')}</span><strong>{'$' + (Number(price) || 0).toFixed(2)} USDT</strong></div><div className="flex justify-between gap-3"><span>{t('workers')}</span><strong>{workers}</strong></div><div className="flex justify-between gap-3"><span>{t('campaignRewardTotal')}</span><strong>{'$' + total.toFixed(2)} USDT</strong></div><div className="flex justify-between gap-3"><span>{t('campaignPlatformFee')}</span><strong>{'$' + fee.toFixed(2)} USDT</strong></div><div className="flex justify-between gap-3 border-t border-[var(--al-border)] pt-3 text-base"><span className="font-extrabold">{t('campaignTotalCharge')}</span><strong className="font-extrabold text-blue-700 dark:text-blue-300">{'$' + grand.toFixed(2)} USDT</strong></div></div>
              <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800 dark:bg-amber-950/35 dark:text-amber-200">{t('campaignLaunchWarning')}</p>
            </div>
          </section>
        )}

        {message && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">{message}</p>}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={goBack} disabled={step === 1 || busy} className="al-control min-h-11 rounded-xl px-5 text-sm disabled:cursor-not-allowed disabled:opacity-40">{t('campaignStepBack')}</button>
          {step < 3 ? <button type="button" onClick={goNext} className="al-control al-control-primary min-h-11 rounded-xl px-6 text-sm">{t('campaignStepContinue')} <span className="ml-2">→</span></button>
            : <button type="submit" disabled={busy} className="al-control al-control-primary min-h-11 rounded-xl px-6 text-sm disabled:cursor-not-allowed disabled:opacity-50"><Icon path="M5 12h14m-7-7 7 7-7 7" className="mr-2 h-4 w-4" />{busy ? t('campaignSaving') : t('campaignLaunchNow')}</button>}
        </div>
      </form>
    </div>
  );
}
