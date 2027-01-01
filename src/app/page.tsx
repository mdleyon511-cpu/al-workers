'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { PUBLIC_CONTENT, type PublicCopy } from '@/lib/public-content';
import { LANDING_ROLES } from '@/lib/landing-roles';
import { PublicNav } from '@/components/PublicPages';
import TelegramCommunity from '@/components/TelegramCommunity';

function StepCard({title,description,index,role}:{title:string;description:string;index:number;role:'worker'|'advertiser'}) {
  const workerIcons = [
    'M16 20v-1.5a4.5 4.5 0 00-4.5-4.5h-3A4.5 4.5 0 004 18.5V20m6-10a4 4 0 110-8 4 4 0 010 8zm8-3h4m-2-2v4',
    'M20 20l-4.5-4.5m2-5.5a7 7 0 11-14 0 7 7 0 0114 0z',
    'M7 3h8l4 4v14H7a2 2 0 01-2-2V5a2 2 0 012-2zm8 0v5h4M9 13h6m-6 4h6',
    'M4 12l5 5L20 6',
    'M5 4h14v16H5zM8 9h8M8 13h5m-5 4h8',
    'M3 7h18v12H3zM3 10h18m4-3V5a2 2 0 00-2-2H7'
  ];
  const advertiserIcons = [
    'M16 20v-1.5a4.5 4.5 0 00-4.5-4.5h-3A4.5 4.5 0 004 18.5V20m6-10a4 4 0 110-8 4 4 0 010 8z',
    'M7 3h8l4 4v14H7a2 2 0 01-2-2V5a2 2 0 012-2zm8 0v5h4M9 13h6m-6 4h6',
    'M12 2v20m7-16H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H5',
    'M4 5h16v14H4zM4 9h16m-12 4h4',
    'M5 4h14v16H5zM8 10l2.5 2.5L16 7m-8 9h8',
    'M3 19V5m0 14h18M7 15l4-4 3 2 6-7'
  ];
  const iconPath = (role === 'worker' ? workerIcons : advertiserIcons)[index] || workerIcons[0];
  return <article className={'al-home-role-step al-home-role-step-'+role}>
    <span className="al-home-step-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={iconPath}/></svg>
    </span>
    <div className="al-home-role-step-content">
      <div className="al-home-role-step-title">
        <span className="al-home-step-index">{String(index+1).padStart(2,'0')}</span>
        <h3>{title}</h3>
      </div>
      <p>{description}</p>
    </div>
  </article>;
}

function FeatureCard({title,description,index}:{title:string;description:string;index:number}) {
  const symbols=['⌕','▦','◫','✓','◈','↗'];
  return <article className="al-home-feature-card">
    <span className="al-home-feature-icon" aria-hidden="true">{symbols[index%symbols.length]}</span>
    <div><h3>{title}</h3><p>{description}</p></div>
  </article>;
}
function SectionHeading({eyebrow,title,description}:{eyebrow:string;title:string;description:string}) {
  return <div className="al-home-section-heading"><span>{eyebrow}</span><h2>{title}</h2><p>{description}</p></div>;
}
function DashboardIllustration({copy}:{copy:PublicCopy}) {
  return <div className="al-dashboard-visual" aria-label="Illustrative preview of the AL Workers task workspace" role="img">
    <div className="al-dashboard-orbit al-dashboard-orbit-a" aria-hidden="true"/>
    <div className="al-dashboard-orbit al-dashboard-orbit-b" aria-hidden="true"/>
    <div className="al-dashboard-back-card" aria-hidden="true">
      <span className="al-mini-panel-label">TASK LIST</span><span className="al-mini-line w-3/4"/><span className="al-mini-line w-full"/><span className="al-mini-line w-2/3"/><span className="al-mini-line w-5/6"/>
    </div>
    <div className="al-dashboard-main-card">
      <div className="al-dashboard-topline"><span className="al-dashboard-mark">AL</span><div><strong>AL Workers</strong><small>{copy.hero.badge}</small></div><span className="al-dashboard-live"><i/> WORKSPACE</span></div>
      <div className="al-dashboard-body">
        <div className="al-dashboard-side">
          <span className="al-mini-panel-label">TASK OVERVIEW</span>
          {['Task details','Proof submitted','Under review','Completed'].map((item,index)=><div className="al-dashboard-task" key={item}><i className={index===3?'is-done':''}/><span>{item}</span><b>{index===3?'✓':'›'}</b></div>)}
        </div>
        <div className="al-dashboard-chart">
          <div className="al-chart-heading"><div><span>WORKSPACE ACTIVITY</span><strong>Task progress</strong></div><span className="al-chart-chip">PREVIEW</span></div>
          <div className="al-chart-lines" aria-hidden="true"><i/><i/><i/><i/></div>
          <svg viewBox="0 0 430 170" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id="alChartGlow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#22d3ee" stopOpacity=".25"/><stop offset="1" stopColor="#22d3ee" stopOpacity="0"/></linearGradient></defs>
            <path d="M0 128 C35 118 48 74 83 89 S133 118 166 72 S226 54 251 77 S303 109 329 50 S389 58 430 16 L430 170 L0 170Z" fill="url(#alChartGlow)"/>
            <path d="M0 128 C35 118 48 74 83 89 S133 118 166 72 S226 54 251 77 S303 109 329 50 S389 58 430 16" fill="none" stroke="#38d9f2" strokeWidth="3.5" strokeLinecap="round"/>
            <path d="M0 145 C40 137 52 113 87 122 S137 133 170 101 S222 88 254 104 S304 123 333 83 S389 88 430 57" fill="none" stroke="#60a5fa" strokeWidth="2.5" strokeLinecap="round" opacity=".9"/>
          </svg>
          <div className="al-chart-legend"><span><i/>Task activity</span><span><i/>Review progress</span></div>
        </div>
      </div>
      <div className="al-dashboard-bottom"><span>SUBMISSION STATUS</span><span className="al-status-pill">● TRACKED IN YOUR ACCOUNT</span></div>
    </div>
    <div className="al-dashboard-float al-dashboard-float-check"><span>✓</span><div><strong>Proof review</strong><small>Submission workflow</small></div></div>
    <div className="al-dashboard-float al-dashboard-float-worker"><span>↗</span><div><strong>Task workspace</strong><small>Worker · Advertiser</small></div></div>
  </div>;
}

type PublicHomepageStats = {
  totalUsers: number;
  completedTasks: number;
  totalPaidUsdt: number;
};

export default function Home() {
  const {lang}=useLang();
  const copy=PUBLIC_CONTENT[lang];
  const roleCopy=LANDING_ROLES[lang];
  const router=useRouter();
  const [sessionChecked,setSessionChecked]=useState(false);
  const [publicStats,setPublicStats]=useState<PublicHomepageStats | null>(null);

  // Check the browser session without allowing the public homepage to remain
  // on a loading screen forever. The server proxy handles cookie-backed sessions.
  useEffect(()=>{
    let active=true;
    let redirected=false;
    const supabase=createClient();

    const goToDashboard=()=>{
      if(!active||redirected) return;
      redirected=true;
      router.replace('/dashboard');
      router.refresh();
    };

    const timeout=window.setTimeout(()=>{
      if(!active||redirected) return;
      console.warn('[home] session check timed out; showing the public homepage');
      setSessionChecked(true);
    },2500);

    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{
      if(session?.user) goToDashboard();
    });

    void supabase.auth.getSession().then(({data,error})=>{
      if(!active||redirected) return;
      if(!error&&data.session?.user) {
        goToDashboard();
        return;
      }
      setSessionChecked(true);
      window.clearTimeout(timeout);
    }).catch(error=>{
      console.error('[home] session check failed:',error);
      if(active&&!redirected) setSessionChecked(true);
      window.clearTimeout(timeout);
    });

    return ()=>{
      active=false;
      window.clearTimeout(timeout);
      subscription.unsubscribe();
    };
  },[router]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    void fetch('/api/public-stats', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => response.ok ? await response.json() as {
        enabled?: boolean;
        totalUsers?: unknown;
        completedTasks?: unknown;
        totalPaidUsdt?: unknown;
      } : null)
      .then((result) => {
        if (!active || !result?.enabled) return;
        const totalUsers = Number(result.totalUsers);
        const completedTasks = Number(result.completedTasks);
        const totalPaidUsdt = Number(result.totalPaidUsdt);
        if (![totalUsers, completedTasks, totalPaidUsdt].every(Number.isFinite)) return;
        setPublicStats({ totalUsers, completedTasks, totalPaidUsdt });
      })
      .catch((error: unknown) => {
        if (active && !(error instanceof DOMException && error.name === 'AbortError')) {
          console.warn('[home] public stats are temporarily unavailable.');
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  if(!sessionChecked) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--al-bg)]" aria-busy="true" aria-label="Loading AL Workers">
        <div className="flex flex-col items-center gap-4 px-6 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/30 bg-cyan-500/10 text-lg font-black tracking-tight text-cyan-500 shadow-lg shadow-cyan-500/10">AL</div>
          <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-cyan-500" />
          </div>
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Loading your workspace…</p>
        </div>
      </main>
    );
  }

  return (
    <div className="al-public-page al-home-page">
      <PublicNav/>
      <section className="al-home-hero">
        <div className="al-home-hero-grid" aria-hidden="true"/>
        <div className="al-home-hero-glow" aria-hidden="true"/>
        <div className="al-home-hero-content">
          <div className="al-home-copy">
            <span className="al-home-badge"><i/> {copy.hero.badge}</span>
            <h1>{copy.hero.first}<span>{copy.hero.accent}</span></h1>
            <p>{copy.hero.description}</p>
            <div className="al-home-hero-actions">
              <Link href="/signup" className="al-button-primary">{copy.hero.primary}<span aria-hidden="true">→</span></Link>
              <Link href="/signup" className="al-button-secondary">{copy.hero.secondary}</Link>
            </div>
            <div className="al-home-login-note"><span>✓</span> <Link href="/login">{copy.hero.signIn}</Link></div>
            <div className="al-home-quick-links"><Link href="/about">{copy.nav.about} ↗</Link><Link href="/how-it-works">{copy.nav.how} ↗</Link></div>
          </div>
          <DashboardIllustration copy={copy}/>
        </div>
        <div className="al-home-hero-bottom" aria-hidden="true"><span/><span/><span/></div>
      </section>

      {publicStats && (
        <section className="al-home-stats" aria-label="AL Workers live platform statistics">
          <div className="al-home-stats-heading">
            <span className="al-home-stats-eyebrow">LIVE PLATFORM OVERVIEW</span>
            <h2>AL Workers in numbers</h2>
          </div>
          <div className="al-home-stats-grid">
            <article className="al-home-stat-card">
              <span className="al-home-stat-icon" aria-hidden="true">👥</span>
              <p>Total Users</p>
              <strong>{publicStats.totalUsers.toLocaleString('en-US')}</strong>
            </article>
            <article className="al-home-stat-card">
              <span className="al-home-stat-icon" aria-hidden="true">✓</span>
              <p>Completed Tasks</p>
              <strong>{publicStats.completedTasks.toLocaleString('en-US')}</strong>
            </article>
            <article className="al-home-stat-card">
              <span className="al-home-stat-icon" aria-hidden="true">$</span>
              <p>Total Paid</p>
              <strong>{'$' + new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(publicStats.totalPaidUsdt) + ' USDT'}</strong>
            </article>
          </div>
        </section>
      )}

      <section className="al-home-intro" id="roles">
        <SectionHeading eyebrow={copy.worker.eyebrow+' / '+copy.advertiser.eyebrow} title={roleCopy.introTitle} description={roleCopy.introDescription}/>
        <div className="al-home-intro-grid">
          <article className="al-home-intro-card al-home-intro-worker">
            <span className="al-role-symbol" aria-hidden="true">W</span>
            <span className="al-home-intro-kicker">{copy.worker.eyebrow}</span>
            <h2>{roleCopy.workerTitle}</h2>
            <p>{roleCopy.workerDescription}</p>
            <Link href="/signup" className="al-text-link">{roleCopy.workerCta} <span aria-hidden="true">→</span></Link>
          </article>
          <article className="al-home-intro-card al-home-intro-advertiser">
            <span className="al-role-symbol" aria-hidden="true">A</span>
            <span className="al-home-intro-kicker">{copy.advertiser.eyebrow}</span>
            <h2>{roleCopy.advertiserTitle}</h2>
            <p>{roleCopy.advertiserDescription}</p>
            <Link href="/signup?next=%2Fpost-task" className="al-text-link">{roleCopy.advertiserCta} <span aria-hidden="true">→</span></Link>
          </article>
        </div>
      </section>

      <section className="al-home-role-flow al-home-role-flow-worker" id="worker-how-it-works">
        <div className="al-home-role-flow-heading">
          <div className="al-home-role-flow-icon" aria-hidden="true">W</div>
          <div><span className="al-section-kicker">{copy.worker.eyebrow}</span><h2>{roleCopy.workerTitle}</h2><p>{roleCopy.workerDescription}</p></div>
        </div>
        <div className="al-home-role-step-grid">
          {roleCopy.workerSteps.map((step,index)=><StepCard key={step.title} {...step} index={index} role="worker"/>)}
        </div>
        <Link href="/signup" className="al-button-primary al-home-role-cta">{roleCopy.workerCta} <span aria-hidden="true">→</span></Link>
      </section>

      <section className="al-home-role-flow al-home-role-flow-advertiser" id="advertiser-how-it-works">
        <div className="al-home-role-flow-heading">
          <div className="al-home-role-flow-icon" aria-hidden="true">A</div>
          <div><span className="al-section-kicker">{copy.advertiser.eyebrow}</span><h2>{roleCopy.advertiserTitle}</h2><p>{roleCopy.advertiserDescription}</p></div>
        </div>
        <div className="al-home-role-step-grid">
          {roleCopy.advertiserSteps.map((step,index)=><StepCard key={step.title} {...step} index={index} role="advertiser"/>)}
        </div>
        <div className="al-home-advertiser-actions">
          <Link href="/signup?next=%2Fpost-task" className="al-button-primary">{roleCopy.advertiserCta} <span aria-hidden="true">→</span></Link>
          <Link href="/login?next=%2Fpost-task" className="al-button-secondary">{copy.hero.signIn}</Link>
        </div>
      </section>

      <section className="al-home-features" id="features">
        <SectionHeading eyebrow={roleCopy.featuresEyebrow} title={roleCopy.featuresTitle} description={roleCopy.featuresDescription}/>
        <div className="al-home-feature-grid">{roleCopy.advertiserFeatures.map((item,index)=><FeatureCard key={item.title} {...item} index={index}/>)}</div>
      </section>

      <section className="al-home-why" id="why-al-workers">
        <div className="al-home-why-visual" aria-hidden="true">
          <div className="al-trust-orbit"/>
          <div className="al-trust-check">✓</div>
          <span>WORKFLOW</span><span>STATUS</span><span>HISTORY</span>
        </div>
        <div className="al-home-why-copy">
          <span className="al-section-kicker">{roleCopy.whyEyebrow}</span>
          <h2>{roleCopy.whyTitle}</h2>
          <p className="al-home-why-description">{roleCopy.whyDescription}</p>
          <div className="al-home-why-points">
            {roleCopy.whyPoints.map((item,index)=><article key={item.title}>
              <span>{String(index+1).padStart(2,'0')}</span><div><h3>{item.title}</h3><p>{item.description}</p></div>
            </article>)}
          </div>
        </div>
      </section>

      <section className="al-home-faq" id="faq-preview">
        <div className="al-home-faq-heading"><div><span className="al-section-kicker">{copy.faq.eyebrow}</span><h2>{copy.faq.title}</h2><p>{copy.faq.description}</p></div><Link href="/faq" className="al-text-link">{copy.faq.viewAll} →</Link></div>
        <div className="al-home-faq-grid">{copy.faq.items.slice(0,6).map(item=><details className="al-home-faq-item" key={item.question}><summary><span>{item.question}</span><i aria-hidden="true">+</i></summary><p>{item.answer}</p></details>)}</div>
      </section>

      <TelegramCommunity variant="full" />

      <section className="al-home-final-cta">
        <div><span className="al-section-kicker">AL WORKERS</span><h2>{copy.cta.title}</h2><p>{copy.cta.description}</p></div>
        <div className="al-home-hero-actions"><Link href="/signup" className="al-button-primary">{copy.cta.worker} →</Link><Link href="/signup" className="al-button-secondary">{copy.cta.advertiser} →</Link></div>
      </section>
    </div>
  );
}
