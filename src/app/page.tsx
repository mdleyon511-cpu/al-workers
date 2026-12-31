'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { PUBLIC_CONTENT, type PublicCopy } from '@/lib/public-content';
import { PublicFooter, PublicNav } from '@/components/PublicPages';

function StepCard({title,description,index}:{title:string;description:string;index:number}) {
  return <article className="al-home-step-card">
    <span className="al-home-step-index">{String(index+1).padStart(2,'0')}</span>
    <div><h3>{title}</h3><p>{description}</p></div>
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

export default function Home() {
  const {lang}=useLang();
  const copy=PUBLIC_CONTENT[lang];
  const router=useRouter();

  // Preserve the existing signed-in redirect without hiding public HTML behind a loading skeleton.
  useEffect(()=>{
    let active=true;
    void (async()=>{
      try {
        const {data,error}=await createClient().auth.getUser();
        if(!error&&active&&data.user) router.replace('/dashboard');
      } catch(error) {
        console.error('[home] session check failed:',error);
      }
    })();
    return ()=>{active=false;};
  },[router]);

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
            <div className="al-home-login-note"><span>✓</span> {copy.hero.signIn}: <Link href="/login">{copy.nav.contact==='Contact'?'Login':copy.hero.signIn}</Link></div>
            <div className="al-home-quick-links"><Link href="/about">{copy.nav.about} ↗</Link><Link href="/how-it-works">{copy.nav.how} ↗</Link></div>
          </div>
          <DashboardIllustration copy={copy}/>
        </div>
        <div className="al-home-hero-bottom" aria-hidden="true"><span/><span/><span/></div>
      </section>

      <section className="al-home-workflows" id="workflows">
        <SectionHeading eyebrow={copy.worker.eyebrow+' / '+copy.advertiser.eyebrow} title={lang==='bn'?'Worker ও Advertiser-এর জন্য আলাদা Workflow':'A clear workflow for every role'} description={copy.how.intro}/>
        <div className="al-home-role-grid">
          <div className="al-home-role-card al-home-role-worker">
            <div className="al-home-role-head"><span className="al-role-symbol">W</span><div><span>{copy.worker.eyebrow}</span><h2>{copy.worker.title}</h2></div></div>
            <p className="al-home-role-description">{copy.worker.description}</p>
            <ol>{copy.worker.steps.map((step,index)=><StepCard key={step.title} {...step} index={index}/>)}</ol>
            <Link href="/signup" className="al-text-link">{copy.worker.cta} <span aria-hidden="true">→</span></Link>
          </div>
          <div className="al-home-role-card al-home-role-advertiser">
            <div className="al-home-role-head"><span className="al-role-symbol">A</span><div><span>{copy.advertiser.eyebrow}</span><h2>{copy.advertiser.title}</h2></div></div>
            <p className="al-home-role-description">{copy.advertiser.description}</p>
            <ol>{copy.advertiser.steps.map((step,index)=><StepCard key={step.title} {...step} index={index}/>)}</ol>
            <Link href="/signup" className="al-text-link">{copy.advertiser.cta} <span aria-hidden="true">→</span></Link>
          </div>
        </div>
      </section>

      <section className="al-home-features" id="features">
        <SectionHeading eyebrow={copy.features.eyebrow} title={copy.features.title} description={copy.features.description}/>
        <div className="al-home-feature-grid">{copy.features.items.map((item,index)=><FeatureCard key={item.title} {...item} index={index}/>)}</div>
      </section>

      <section className="al-home-trust">
        <div className="al-trust-visual" aria-hidden="true"><div className="al-trust-orbit"/><div className="al-trust-check">✓</div><span>WORKFLOW</span><span>STATUS</span><span>HISTORY</span></div>
        <div><span className="al-section-kicker">AL WORKERS / TRANSPARENCY</span><h2>{copy.trust.title}</h2><p>{copy.trust.description}</p><Link href="/faq" className="al-text-link">{copy.nav.faq} <span aria-hidden="true">→</span></Link></div>
      </section>

      <section className="al-home-faq" id="faq-preview">
        <div className="al-home-faq-heading"><div><span className="al-section-kicker">{copy.faq.eyebrow}</span><h2>{copy.faq.title}</h2><p>{copy.faq.description}</p></div><Link href="/faq" className="al-text-link">{copy.faq.viewAll} →</Link></div>
        <div className="al-home-faq-grid">{copy.faq.items.slice(0,6).map(item=><details className="al-home-faq-item" key={item.question}><summary><span>{item.question}</span><i aria-hidden="true">+</i></summary><p>{item.answer}</p></details>)}</div>
      </section>

      <section className="al-home-final-cta">
        <div><span className="al-section-kicker">AL WORKERS</span><h2>{copy.cta.title}</h2><p>{copy.cta.description}</p></div>
        <div className="al-home-hero-actions"><Link href="/signup" className="al-button-primary">{copy.cta.worker} →</Link><Link href="/signup" className="al-button-secondary">{copy.cta.advertiser} →</Link></div>
      </section>
      <PublicFooter/>
    </div>
  );
}
