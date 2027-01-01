'use client';

import Link from 'next/link';
import LanguageSelect from '@/components/LanguageSelect';
import ThemeToggle from '@/components/ThemeToggle';
import { PUBLIC_CONTENT, type PublicStep } from '@/lib/public-content';
import { useLang } from '@/lib/i18n';
import SocialLinks from '@/components/SocialLinks';
import TelegramCommunity from '@/components/TelegramCommunity';

function PageHero({ eyebrow, title, description, action }: { eyebrow:string; title:string; description:string; action?:React.ReactNode }) {
  return (
    <section className="al-public-hero">
      <div className="al-public-hero-grid" aria-hidden="true" />
      <div className="al-public-hero-glow" aria-hidden="true" />
      <div className="relative z-10 max-w-3xl">
        <p className="al-public-eyebrow">{eyebrow}</p>
        <h1 className="al-public-title">{title}</h1>
        <p className="al-public-lead">{description}</p>
        {action}
      </div>
    </section>
  );
}

function StepCard({ step, index }: { step:PublicStep; index:number }) {
  return (
    <li className="al-step-card">
      <span className="al-step-number">{String(index+1).padStart(2,'0')}</span>
      <div>
        <h3>{step.title}</h3>
        <p>{step.description}</p>
      </div>
    </li>
  );
}

function StepSection({ eyebrow, title, description, steps, variant }: { eyebrow:string; title:string; description:string; steps:PublicStep[]; variant:'worker'|'advertiser' }) {
  return (
    <section className={'al-detail-step-section al-detail-step-'+variant}>
      <div className="al-section-heading">
        <span className="al-section-kicker">{variant==='worker'?'01':'02'} / {eyebrow}</span>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      <ol className="al-step-grid">
        {steps.map((step,index)=><StepCard key={step.title} step={step} index={index}/>)}
      </ol>
    </section>
  );
}

export function PublicNav() {
  const {lang}=useLang();
  const copy=PUBLIC_CONTENT[lang];
  return (
    <nav className="al-public-nav" aria-label="Public site navigation">
      <Link href="/" className="al-public-nav-brand"><span className="al-public-brand-mark" aria-hidden="true">AL</span><span>AL Workers</span></Link>
      <div className="al-public-nav-links">
        <Link href="/">{copy.nav.home}</Link>
        <Link href="/about">{copy.nav.about}</Link>
        <Link href="/how-it-works">{copy.nav.how}</Link>
        <Link href="/faq">{copy.nav.faq}</Link>
        <Link href="/contact">{copy.nav.contact}</Link>
      </div>
      <div className="al-public-nav-tools">
        <LanguageSelect className="w-[112px] sm:w-[132px]"/>
        <ThemeToggle/>
        <Link href="/login" className="al-public-nav-login">{copy.hero.signIn}</Link>
        <Link href="/signup" className="al-public-nav-signup">{copy.hero.primary}</Link>
      </div>
      <details className="al-public-mobile-nav">
        <summary aria-label="Open public navigation"><span className="sr-only">Open public navigation</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></summary>
        <div className="al-public-mobile-menu">
          <Link href="/">{copy.nav.home}</Link>
          <Link href="/about">{copy.nav.about}</Link>
          <Link href="/how-it-works">{copy.nav.how}</Link>
          <Link href="/faq">{copy.nav.faq}</Link>
          <Link href="/contact">{copy.nav.contact}</Link>
          <Link href="/login">{copy.hero.signIn}</Link>
          <Link href="/signup">{copy.hero.primary}</Link>
        </div>
      </details>
    </nav>
  );
}

export function PublicFooter() {
  const {lang}=useLang();
  const copy=PUBLIC_CONTENT[lang];
  return (
    <footer className="al-public-footer">
      <div className="al-public-footer-main">
        <Link href="/" className="al-public-nav-brand"><span className="al-public-brand-mark" aria-hidden="true">AL</span><span>AL Workers</span></Link>
        <p>{copy.footer.tagline}</p>
        <nav aria-label="Footer navigation">
          <Link href="/about">{copy.nav.about}</Link>
          <Link href="/how-it-works">{copy.nav.how}</Link>
          <Link href="/faq">{copy.nav.faq}</Link>
          <Link href="/contact">{copy.nav.contact}</Link>
        </nav>
      </div>
      <div className="al-public-footer-community">
        <TelegramCommunity variant="compact" />
      </div>
      <SocialLinks className="mt-5" />
      <div className="al-public-footer-bottom"><span>© {new Date().getFullYear()} AL Workers</span><span>{copy.footer.copyright}</span><span>USDT · BNB Smart Chain</span></div>
    </footer>
  );
}

export function AboutContent() {
  const {lang}=useLang();
  const copy=PUBLIC_CONTENT[lang];
  return (
    <div className="al-public-page">
      <PublicNav/>
      <PageHero eyebrow={copy.about.eyebrow} title={copy.about.title} description={copy.about.intro} action={<div className="al-public-hero-actions"><Link href="/how-it-works" className="al-button-secondary">{copy.nav.how} <span aria-hidden="true">→</span></Link><Link href="/signup" className="al-button-primary">{copy.hero.primary} <span aria-hidden="true">→</span></Link></div>}/>
      <div className="al-public-content-grid">
        <section className="al-public-copy-card"><span className="al-section-kicker">01 / PURPOSE</span><h2>{copy.about.purposeTitle}</h2><p>{copy.about.purpose}</p></section>
        <section className="al-public-copy-card"><span className="al-section-kicker">02 / ROLES</span><h2>{copy.about.rolesTitle}</h2><p>{copy.about.roles}</p></section>
      </div>
      <section className="al-public-feature-section">
        <div className="al-section-heading"><span className="al-section-kicker">03 / PLATFORM</span><h2>{copy.about.featuresTitle}</h2></div>
        <div className="al-public-feature-grid">
          {copy.features.items.map((item,index)=><article className="al-public-feature-card" key={item.title}><span className="al-public-feature-icon" aria-hidden="true">{['⌕','▦','◫','✓','◈','↗'][index]}</span><h3>{item.title}</h3><p>{item.description}</p></article>)}
        </div>
      </section>
      <section className="al-public-cta"><div><h2>{copy.cta.title}</h2><p>{copy.cta.description}</p></div><div className="al-public-hero-actions"><Link href="/signup" className="al-button-primary">{copy.cta.worker} →</Link><Link href="/signup" className="al-button-secondary">{copy.cta.advertiser} →</Link></div></section>
    </div>
  );
}

export function HowItWorksContent() {
  const {lang}=useLang();
  const copy=PUBLIC_CONTENT[lang];
  return (
    <div className="al-public-page">
      <PublicNav/>
      <PageHero eyebrow={copy.how.eyebrow} title={copy.how.title} description={copy.how.intro} action={<div className="al-public-hero-actions"><Link href="/signup" className="al-button-primary">{copy.hero.primary} →</Link><Link href="/faq" className="al-button-secondary">{copy.nav.faq}</Link></div>}/>
      <div className="al-how-content">
        <StepSection eyebrow={copy.worker.eyebrow} title={copy.worker.title} description={copy.worker.description} steps={copy.worker.steps} variant="worker"/>
        <StepSection eyebrow={copy.advertiser.eyebrow} title={copy.advertiser.title} description={copy.advertiser.description} steps={copy.advertiser.steps} variant="advertiser"/>
      </div>
      <section className="al-public-cta"><div><h2>{copy.cta.title}</h2><p>{copy.cta.description}</p></div><div className="al-public-hero-actions"><Link href="/signup" className="al-button-primary">{copy.cta.worker} →</Link><Link href="/signup" className="al-button-secondary">{copy.cta.advertiser} →</Link></div></section>
    </div>
  );
}

export function FaqContent() {
  const {lang}=useLang();
  const copy=PUBLIC_CONTENT[lang];
  const categories=Array.from(new Set(copy.faq.items.map(item=>item.category)));
  return (
    <div className="al-public-page">
      <PublicNav/>
      <PageHero eyebrow={copy.faq.eyebrow} title={copy.faq.title} description={copy.faq.description}/>
      <div className="al-faq-page-content">
        {categories.map((category,index)=>(
          <section className="al-faq-category" key={category}>
            <div className="al-section-heading"><span className="al-section-kicker">{String(index+1).padStart(2,'0')} / FAQ CATEGORY</span><h2>{category}</h2></div>
            <div className="al-faq-list">
              {copy.faq.items.filter(item=>item.category===category).map((item,itemIndex)=>(
                <details className="al-faq-row" key={item.question}>
                  <summary><span className="al-faq-row-index">{String(itemIndex+1).padStart(2,'0')}</span><span>{item.question}</span><span className="al-faq-plus" aria-hidden="true">+</span></summary>
                  <p>{item.answer}</p>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>
      <section className="al-public-cta"><div><h2>{copy.contact.title}</h2><p>{copy.contact.intro}</p></div><Link href="/contact" className="al-button-primary">{copy.nav.contact} →</Link></section>
    </div>
  );
}

export function ContactContent() {
  const {lang}=useLang();
  const copy=PUBLIC_CONTENT[lang];
  return (
    <div className="al-public-page">
      <PublicNav/>
      <PageHero eyebrow={copy.contact.eyebrow} title={copy.contact.title} description={copy.contact.intro}/>
      <div className="al-contact-grid">
        <section className="al-contact-card"><span className="al-public-feature-icon" aria-hidden="true">✉</span><h2>{copy.contact.supportTitle}</h2><p>{copy.contact.support}</p><div className="al-public-hero-actions"><Link href="/login" className="al-button-primary">{copy.contact.login} →</Link><Link href="/faq" className="al-button-secondary">{copy.contact.faq}</Link></div></section>
        <aside className="al-contact-note"><span className="al-section-kicker">ACCOUNT SAFETY</span><h2>{copy.faq.items[7].category}</h2><p>{copy.contact.note}</p></aside>
      </div>
    </div>
  );
}
