import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ExternalLink,
  Pause,
  Play,
  ShieldCheck,
} from 'lucide-react';
import { PLAN_POLICIES } from '@sprintdm/shared';
import { HOME_FAQS } from '../seo/metadata';
import { SIGNUP_URL } from '../lib/urls';
import { SitePhoneSimulator } from '../components/SitePhoneSimulator';
import { ProductWorkbenchSection } from '../components/ProductWorkbenchSection';

const FOUR_STEPS = [
  {
    num: '01',
    title: 'Connect Instagram',
    body: 'Sign in directly through official Meta Instagram Login. Creator and Business accounts work with zero Facebook Page setup.',
  },
  {
    num: '02',
    title: 'Pick a word or playbook',
    body: 'Match any Reel, your next upload, or Stories. Launch Comment-to-DM, Follow-Gate, Email Capture, or Click Reminder.',
  },
  {
    num: '03',
    title: 'Schedule on your Calendar',
    body: 'Plan Posts, Reels, and Carousels ahead of time with your DM automation rule automatically armed for publish.',
  },
  {
    num: '04',
    title: 'Share your Link-in-Bio',
    body: 'Send followers from every DM and bio tap to a fast Link-in-Bio page with 12 built-in themes and click tracking.',
  },
] as const;

const USE_CASES = [
  {
    role: 'Reels creators',
    detail: 'Turn every "LINK" comment into an instant DM, grow followers with Follow-Gate, and send viewers straight to your Link-in-Bio.',
  },
  {
    role: 'Coaches & educators',
    detail: 'Deliver checklists and workshops with the Freebie for Email playbook, save leads inside DMs, and follow up if links go unclicked.',
  },
  {
    role: 'Digital sellers',
    detail: 'Schedule launch Reels across the Content Calendar with auto-attached comment rules and track every click by post.',
  },
  {
    role: 'Small studios',
    detail: 'Run up to three Instagram accounts under one $29 one-time workspace with clean analytics and zero branding footers.',
  },
] as const;

const COMPARISON_ROWS = [
  {
    factor: 'Pricing model',
    sprintdm: '$0 free tier, or $29 paid once',
    others: 'Monthly subscription per contact or account',
  },
  {
    factor: 'Free monthly volume',
    sprintdm: `${PLAN_POLICIES.free.monthlyDmLimit?.toLocaleString()} DMs and ${PLAN_POLICIES.free.monthlyPostLimit} scheduled posts`,
    others: 'Tight contact caps or short trial limits',
  },
  {
    factor: 'Instagram trust & login',
    sprintdm: 'Official Meta Instagram Login (no Facebook Page)',
    others: 'Often requires Business Portfolio & Page maze',
  },
  {
    factor: 'Scheduling & Content Calendar',
    sprintdm: 'Posts, Reels & Carousels with auto-attached rules',
    others: 'Separate monthly scheduling subscription',
  },
  {
    factor: 'Link-in-Bio & playbooks',
    sprintdm: '12-theme Link-in-Bio, Follow-Gate & Email Capture',
    others: 'Locked behind higher recurring tiers or separate apps',
  },
] as const;

export function HomePage() {
  const free = PLAN_POLICIES.free;
  const unlimited = PLAN_POLICIES.lifetime;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      v.pause();
      setPaused(true);
    }
  }, []);

  function togglePlayback() {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play();
      setPaused(false);
    } else {
      v.pause();
      setPaused(true);
    }
  }

  return (
    <>
      {/* 1. Zorcha-inspired Full-Bleed Sunlit Lifestyle Hero + Floating Comment -> DM Cards */}
      <section className="site-lifestyle-hero">
        <img
          src="/images/hero-lifestyle-bg.webp"
          alt="Creator smiling while reading incoming Instagram DMs on a sunlit city street"
          width={1344}
          height={756}
          fetchPriority="high"
          className="site-lifestyle-hero-img"
        />
        <div className="site-lifestyle-hero-scrim" aria-hidden="true" />

        {/* Centered Editorial Headline + High-Contrast White Pill CTA (leaves creator face clear below) */}
        <div className="site-container relative z-10 flex flex-col items-center pt-24 pb-6 text-center md:pt-24 md:pb-8">
          <motion.div
            initial={{ opacity: 1, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="flex max-w-4xl flex-col items-center gap-3.5"
          >
            <h1 className="site-hero-h1">
              Turn Instagram comments
              <br className="hidden sm:inline" /> into DMs without a monthly tax.
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-[var(--color-hero-subtext)] md:text-base">
              Automated replies, follow checks, email capture, Reel scheduling, and a built-in Link-in-Bio. Free for {free.monthlyDmLimit?.toLocaleString()} DMs/mo—or <strong className="font-semibold text-white">$29 paid once</strong>.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <a href={SIGNUP_URL} className="site-btn-hero-white site-btn-compact">
                <span className="pl-1">Start automating for free</span>
                <span className="site-btn-arrow-circle" aria-hidden="true">
                  <ArrowRight size={14} />
                </span>
              </a>
              <Link to="/pricing" className="site-btn-hero-glass site-btn-compact">
                See pricing ($0 &amp; $29)
              </Link>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs font-medium text-white/90">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={13} aria-hidden="true" />
                <span>Official Meta Instagram Login</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check size={13} aria-hidden="true" />
                <span>No card required</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check size={13} aria-hidden="true" />
                <span>No Facebook Page needed</span>
              </span>
            </div>
          </motion.div>
        </div>

        {/* Breathing space framing the smiling creator below the CTA */}
        <div className="min-h-[12rem] flex-1 md:min-h-[14rem]" aria-hidden="true" />

        {/* Flanking Floating Comment -> DM Visual Cards over the Lifestyle Scene */}
        <div className="site-container relative z-10 pb-7 md:pb-10">
          <div className="mx-auto grid max-w-5xl grid-cols-1 items-end gap-4 md:grid-cols-12 md:gap-6">
            <motion.div
              initial={{ opacity: 1, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col gap-2 md:col-span-4"
            >
              <div className="flex items-center gap-2 text-xs font-medium text-white drop-shadow">
                <span className="hero-step-badge">1</span>
                <span>When someone comments on your Reel</span>
              </div>
              <div className="hero-flow-card flex items-start gap-3 p-3.5 text-left">
                <img
                  src="/images/creator-avatar.webp"
                  alt=""
                  width={34}
                  height={34}
                  className="h-8.5 w-8.5 shrink-0 rounded-full object-cover"
                />
                <div className="min-w-0 flex-1 text-xs">
                  <p className="font-semibold text-[var(--color-hero-card-text)]">
                    aarav.frames
                  </p>
                  <p className="mt-0.5 text-[var(--color-hero-card-muted)]">
                    Send me the link for the{' '}
                    <span className="inline-block rounded bg-[var(--color-accent-muted)] px-1.5 py-0.5 font-semibold text-[var(--color-text-accent)]">
                      GUIDE
                    </span>
                  </p>
                </div>
              </div>
            </motion.div>

            <div className="hidden md:col-span-4 md:block" aria-hidden="true" />

            <motion.div
              initial={{ opacity: 1, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.52, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col gap-2 md:col-span-4"
            >
              <div className="flex items-center gap-2 text-xs font-medium text-white drop-shadow">
                <span className="hero-step-badge">2</span>
                <span>SprintDM replies straight in DMs</span>
              </div>
              <div className="hero-flow-card flex flex-col gap-2.5 p-3.5 text-left">
                <p className="text-xs leading-snug text-[var(--color-hero-card-text)]">
                  Here is your Reel hook checklist. Tap below to open.
                </p>
                <span className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-elevated px-3 py-1.5 text-xs font-semibold text-[var(--color-hero-card-text)]">
                  <span>Open checklist</span>
                  <ExternalLink size={12} aria-hidden="true" />
                </span>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. Interactive Titanium iPhone 16 Pro Live Demo Stage */}
      <motion.section
        initial={{ opacity: 1, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
        className="border-b border-border bg-body py-20 md:py-24"
      >
        <div className="site-container">
          <SitePhoneSimulator />
        </div>
      </motion.section>

      {/* 3. Light-Mode 14s Launch Film Showcase */}
      <motion.section
        initial={{ opacity: 1, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
        className="bg-surface py-20 md:py-24"
      >
        <div className="site-container flex flex-col gap-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-xl">
              <h2 className="site-section-h2">See the whole workflow in 14 seconds</h2>
              <p className="mt-2.5 text-secondary">
                From keyword comment to scheduled Reel, Content Calendar, and click analytics—one clean light workspace.
              </p>
            </div>
            <button
              type="button"
              onClick={togglePlayback}
              className="site-btn-secondary site-btn-compact w-fit"
            >
              {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
              <span>{paused ? 'Play preview' : 'Pause preview'}</span>
            </button>
          </div>

          <div
            className="showcase-video-frame aspect-video w-full"
            style={{
              backgroundImage: 'url(/media/sprintdm-showcase-poster.webp)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <video
              ref={videoRef}
              src="/media/sprintdm-showcase.mp4"
              poster="/media/sprintdm-showcase-poster.webp"
              autoPlay
              loop
              muted
              playsInline
              preload="auto"
              aria-label="SprintDM product walkthrough showing Comment-to-DM, Dashboard, Content Calendar, Reel Scheduler, and Analytics"
              className="relative z-10 block h-full w-full object-cover"
            />
          </div>
        </div>
      </motion.section>

      {/* 4. MailCheap-style Problem / Math Band (DM Automation + Scheduling + Content Calendar) */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.14 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="border-t border-border bg-body py-20 md:py-28"
      >
        <div className="site-container flex flex-col gap-10">
          <div className="max-w-3xl">
            <h2 className="site-section-h2">
              Stop paying every month for your comment section, scheduling, and Content Calendar.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-secondary md:text-lg">
              Most tools punish you when a Reel takes off—charging extra tiers for DMs, separate apps for Reel scheduling and Content Calendars, and another bill for your Link-in-Bio. SprintDM keeps them in one flat workspace you can own once.
            </p>
          </div>

          <div className="site-card-grid-2">
            <div className="site-card flex flex-col gap-4 p-7 md:p-9">
              <p className="text-sm font-semibold text-secondary">
                Stacking monthly creator tools
              </p>
              <ul className="flex flex-col gap-3 border-t border-border pt-4 text-sm text-secondary">
                <li>Recurring DM automation bill that climbs every time contacts grow</li>
                <li>Separate monthly tool for Reel scheduling and a Content Calendar</li>
                <li>Extra paid add-on for Follow-Gate, email capture, or Link-in-Bio</li>
                <li>Confusing multi-page Business Portfolio setup just to connect</li>
              </ul>
            </div>

            <div className="site-card-accent flex flex-col gap-4 p-7 md:p-9">
              <p className="text-sm font-semibold text-[var(--color-text-accent)]">
                One SprintDM workspace ($0 free or $29 once)
              </p>
              <ul className="flex flex-col gap-3 border-t border-border pt-4 text-sm text-primary">
                <li className="flex items-start gap-2.5">
                  <Check size={15} className="mt-0.5 shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                  <span>2,500 DMs/mo free forever, or unlimited DMs with one $29 payment</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check size={15} className="mt-0.5 shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                  <span>Built-in Reel &amp; Carousel Scheduler and monthly Content Calendar</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check size={15} className="mt-0.5 shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                  <span>Follow-Gate, email capture, reminders, and Link-in-Bio included</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check size={15} className="mt-0.5 shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                  <span>Direct official Meta Instagram Login in under 60 seconds</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </motion.section>

      {/* 5. LinkPlease-style 4-Step Flow (Link-in-Bio as Step 04) */}
      <motion.section
        id="how-it-works"
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.14 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="border-t border-border bg-surface py-16 md:py-24"
      >
        <div className="site-container flex flex-col gap-10">
          <div className="max-w-2xl">
            <h2 className="site-section-h2">
              From Reel comment to Link-in-Bio click in four steps
            </h2>
          </div>

          <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            {FOUR_STEPS.map((step) => (
              <div
                key={step.num}
                className="flex flex-col gap-2.5 py-6 first:pt-0 last:pb-0 lg:px-7 lg:py-2 lg:first:pl-0 lg:last:pr-0"
              >
                <span className="font-mono-meta text-xs font-medium text-[var(--color-text-accent)]">
                  {step.num}
                </span>
                <h3 className="text-lg font-semibold text-primary">{step.title}</h3>
                <p className="text-sm leading-relaxed text-secondary">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </motion.section>

      {/* 6. Crisp Light-Mode Populated Workspace Walkthrough */}
      <ProductWorkbenchSection />

      {/* 7. Creator Use Cases */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.14 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="border-t border-border bg-surface py-20 md:py-24"
      >
        <div className="site-container flex flex-col gap-10">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-xl">
              <h2 className="site-section-h2">Made for how creators actually sell and grow</h2>
            </div>
            <Link to="/features/link-in-bio" className="site-btn-secondary site-btn-compact w-fit">
              About Link-in-Bio
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>

          <div className="site-card-grid-4">
            {USE_CASES.map((u) => (
              <div key={u.role} className="site-card flex flex-col gap-2.5 p-6">
                <h3 className="text-base font-semibold text-primary">{u.role}</h3>
                <p className="text-sm leading-relaxed text-secondary">{u.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </motion.section>

      {/* 8. Pricing ($0 vs $29 once) & Honest Comparison */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.14 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="border-t border-border bg-body py-20 md:py-28"
      >
        <div className="site-container flex flex-col gap-12">
          <div className="max-w-2xl">
            <h2 className="site-section-h2">Pay once instead of every month</h2>
            <p className="mt-3 text-secondary">
              Start free with 2,500 DMs and 15 scheduled posts a month. Upgrade once for $29 when you want unlimited volume, Follow-Gate, and three Instagram accounts.
            </p>
          </div>

          <div className="site-card-grid-2">
            <article className="site-card flex flex-col justify-between gap-6 p-7 md:p-9">
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">Free Starter</h3>
                  <span className="font-mono-meta text-xs text-secondary">No card required</span>
                </div>
                <p className="text-5xl font-semibold tabular-nums">$0</p>
                <ul className="flex flex-col gap-2.5 border-t border-border pt-5 text-sm text-secondary">
                  <li className="flex items-center gap-2.5">
                    <Check size={15} className="shrink-0 text-primary" aria-hidden="true" />
                    <span>{free.maxIgAccounts} Instagram Creator or Business account</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check size={15} className="shrink-0 text-primary" aria-hidden="true" />
                    <span>{free.monthlyDmLimit?.toLocaleString()} automated DMs every month</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check size={15} className="shrink-0 text-primary" aria-hidden="true" />
                    <span>{free.monthlyPostLimit} scheduled posts on your Content Calendar</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check size={15} className="shrink-0 text-primary" aria-hidden="true" />
                    <span>Built-in Link-in-Bio with all 12 themes</span>
                  </li>
                </ul>
              </div>
              <a href={SIGNUP_URL} className="site-btn-secondary w-full">
                Create free account
              </a>
            </article>

            <article className="site-card-accent flex flex-col justify-between gap-6 p-7 md:p-9">
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-[var(--color-text-accent)]">
                    Creator Unlimited
                  </h3>
                  <span className="font-mono-meta text-xs text-[var(--color-text-accent)]">
                    One-time payment
                  </span>
                </div>
                <div className="flex items-baseline gap-2.5">
                  <p className="text-5xl font-semibold tabular-nums">$29</p>
                  <span className="text-sm text-secondary">paid once</span>
                </div>
                <ul className="flex flex-col gap-2.5 border-t border-border pt-5 text-sm text-secondary">
                  <li className="flex items-center gap-2.5">
                    <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span>Up to {unlimited.maxIgAccounts} Instagram accounts</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span>Unlimited DMs, scheduling &amp; Content Calendar</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span>Follow-Gate &amp; up to {unlimited.maxPublicReplies} reply variations</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span>Custom Link-in-Bio colors, zero DM branding, {unlimited.analyticsMaxDays}-day analytics</span>
                  </li>
                </ul>
              </div>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <a href={SIGNUP_URL} className="site-btn-primary flex-1">
                  Start free, upgrade anytime
                </a>
                <Link to="/pricing" className="site-btn-secondary">
                  Compare
                </Link>
              </div>
            </article>
          </div>

          <div className="site-card overflow-x-auto">
            <table className="site-table">
              <thead>
                <tr>
                  <th>Workflow factor</th>
                  <th>SprintDM</th>
                  <th>Monthly contact-based tools</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.factor}>
                    <td className="font-medium text-primary">{row.factor}</td>
                    <td className="text-primary">{row.sprintdm}</td>
                    <td className="text-secondary">{row.others}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </motion.section>

      {/* 9. Hairline FAQs */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.14 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="border-t border-border bg-surface py-20 md:py-24"
      >
        <div className="site-container grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 className="site-section-h2">Questions</h2>
            <p className="mt-3 text-sm leading-relaxed text-secondary">
              Straight answers on Meta API safety, Instagram Login, free limits, and one-time pricing.
            </p>
          </div>

          <div className="lg:col-span-8">
            {HOME_FAQS.map((faq) => (
              <details key={faq.question} className="site-faq-row group">
                <summary className="site-faq-summary">
                  <span>{faq.question}</span>
                  <ChevronDown
                    size={17}
                    className="shrink-0 text-secondary transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <p className="pb-5 pr-8 text-sm leading-relaxed text-secondary">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </motion.section>

      {/* 10. Zorcha-Inspired Closing Band: Centered CTA + Giant sprintdm Wordmark Behind Cutout Creatives */}
      <section className="zorcha-closing-band border-t border-border pt-20 md:pt-28">
        <div className="site-container flex flex-col items-center text-center">
          <h2 className="site-display-h1 max-w-2xl">
            Where creators win their comments back
          </h2>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-secondary md:text-lg">
            Automate DMs, schedule Reels, and share your Link-in-Bio from one clean workspace—free to start, or $29 paid once.
          </p>
          <div className="mt-7 flex flex-col items-center gap-3">
            <a href={SIGNUP_URL} className="site-btn-primary pr-2">
              <span>Start for free</span>
              <span className="site-btn-arrow-circle-inv" aria-hidden="true">
                <ArrowRight size={14} />
              </span>
            </a>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary">
              <ShieldCheck size={14} className="text-[var(--color-text-accent)]" aria-hidden="true" />
              <span>Official Meta Instagram Login &amp; Graph API</span>
            </span>
          </div>
        </div>

        <div className="zorcha-wordmark-stage px-4 md:px-8">
          <p className="zorcha-giant-wordmark" aria-hidden="true">
            sprintdm
          </p>
          <img
            src="/images/footer-creatives-group.webp"
            alt="Group of independent creators, photographers, designers, and musicians"
            width={1293}
            height={491}
            loading="lazy"
            className="zorcha-creatives-cutout"
          />
        </div>
      </section>
    </>
  );
}
