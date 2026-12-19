import { Link } from 'react-router-dom';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';
import {
  META_PRIVATE_REPLY_HOURLY_SAFE_LIMIT,
  META_PUBLIC_REPLY_HOURLY_SAFE_LIMIT,
  PLAN_POLICIES,
} from '@sprintdm/shared';
import { HOME_FAQS } from '../seo/metadata';
import { LOGIN_URL, SIGNUP_URL } from '../lib/urls';
import { SitePhoneSimulator } from '../components/SitePhoneSimulator';
import { ProductWorkbenchSection } from '../components/ProductWorkbenchSection';
import { BioStudioShowcase } from '../components/BioStudioShowcase';
import { useScrollReveal } from '../lib/useScrollReveal';

const THREE_STEPS = [
  {
    num: '01',
    title: 'Connect Instagram directly',
    body: 'Official Instagram Login OAuth for Creator and Business accounts. No Facebook Page or ad account required.',
  },
  {
    num: '02',
    title: 'Pick a keyword or playbook',
    body: 'Choose Comment-to-DM, Follow-Gate, Email Capture, Story Reply, or Click Reminder in under a minute.',
  },
  {
    num: '03',
    title: 'Reply safely and track clicks',
    body: `Paced automatically at ${META_PRIVATE_REPLY_HOURLY_SAFE_LIMIT} private / ${META_PUBLIC_REPLY_HOURLY_SAFE_LIMIT} public replies per hour with real-time click logs.`,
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
    others: 'Tight contact caps or trial ceilings',
  },
  {
    factor: 'Instagram onboarding',
    sprintdm: 'Direct Instagram Login OAuth',
    others: 'Business Portfolio and Facebook Page linking',
  },
  {
    factor: 'Growth playbooks',
    sprintdm: 'Follow-Gate, Email Capture & Link Reminders included',
    others: 'Split across higher recurring tiers or add-ons',
  },
  {
    factor: 'Creator tools included',
    sprintdm: 'Reel Calendar Scheduler + 12 Link-in-Bio themes',
    others: 'Separate monthly subscriptions',
  },
] as const;

export function HomePage() {
  const free = PLAN_POLICIES.free;
  const unlimited = PLAN_POLICIES.lifetime;
  const stepsReveal = useScrollReveal<HTMLElement>();
  const pricingReveal = useScrollReveal<HTMLElement>();
  const faqReveal = useScrollReveal<HTMLElement>();

  return (
    <>
      {/* Hero — Hallmark Dusk slate-navy atmosphere + Machined Titanium iPhone 16 Pro */}
      <section className="site-hero-section py-10 md:py-16">
        <div className="site-hero-backdrop" aria-hidden="true">
          <img
            src="/images/dusk-hero-bg.webp"
            alt=""
            width={1344}
            height={756}
            fetchPriority="high"
            className="site-hero-img"
          />
          <div className="site-hero-scrim" />
        </div>

        <div className="site-container site-hero-grid">
          <div className="flex flex-col gap-6">
            <h1 className="site-display-h1">
              Comment a word. Send the link.
            </h1>
            <p className="max-w-lg text-lg leading-relaxed text-secondary md:text-xl">
              Instagram DM automation, Follow-Gate, email capture, Reel scheduling, and{' '}
              <span className="font-mono-meta text-primary">sprintdm.site/@username</span>{' '}
              without a monthly subscription tax.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a href={SIGNUP_URL} className="site-btn-primary">
                Start free
                <ArrowRight size={16} aria-hidden="true" />
              </a>
              <Link to="/pricing" className="site-btn-secondary">
                See pricing ($0 &amp; $29)
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 text-sm text-secondary">
              <span className="inline-flex items-center gap-2">
                <Check size={15} className="text-[var(--color-text-accent)]" aria-hidden="true" />
                <span className="tabular-nums">
                  {free.monthlyDmLimit?.toLocaleString()} DMs/mo free
                </span>
              </span>
              <span className="inline-flex items-center gap-2">
                <Check size={15} className="text-[var(--color-text-accent)]" aria-hidden="true" />
                <span>No Facebook Page needed</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <Check size={15} className="text-[var(--color-text-accent)]" aria-hidden="true" />
                <span>$29 once for Unlimited</span>
              </span>
            </div>
          </div>

          <SitePhoneSimulator />
        </div>
      </section>

      {/* Clean 3-step visual flow */}
      <section
        ref={stepsReveal.ref}
        className={`reveal-block bg-surface py-16 md:py-20 ${
          stepsReveal.revealed ? 'is-revealed' : ''
        }`}
      >
        <div className="site-container">
          <div className="grid grid-cols-1 divide-y divide-border md:grid-cols-3 md:divide-x md:divide-y-0">
            {THREE_STEPS.map((step) => (
              <div
                key={step.num}
                className="flex flex-col gap-2.5 py-6 first:pt-0 last:pb-0 md:px-8 md:py-2 md:first:pl-0 md:last:pr-0"
              >
                <span className="font-mono-meta text-xs text-[var(--color-text-accent)]">
                  {step.num}
                </span>
                <h2 className="text-lg font-medium text-primary">{step.title}</h2>
                <p className="text-sm leading-relaxed text-secondary">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Full-width Dusk editorial banner + Interactive Workbench */}
      <ProductWorkbenchSection />

      {/* 12-Theme Link-in-Bio Studio on real titanium iPhone 16 Pro */}
      <BioStudioShowcase />

      {/* Pricing & Honest Comparison */}
      <section
        ref={pricingReveal.ref}
        className={`reveal-block border-t border-border py-20 md:py-28 ${
          pricingReveal.revealed ? 'is-revealed' : ''
        }`}
      >
        <div className="site-container flex flex-col gap-12">
          <div className="max-w-2xl">
            <h2 className="site-section-h2">
              Pay once instead of every month
            </h2>
            <p className="mt-3 text-secondary">
              Start free with 2,500 DMs a month. Upgrade once for $29 when you want unlimited volume, Follow-Gate, and three Instagram accounts.
            </p>
          </div>

          <div className="site-card-grid-2">
            <article className="site-card flex flex-col justify-between gap-6 p-7 md:p-9">
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-medium">Free Starter</h3>
                  <span className="font-mono-meta text-xs text-secondary">No card required</span>
                </div>
                <p className="text-5xl font-medium tabular-nums">$0</p>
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
                    <span>{free.monthlyPostLimit} scheduled posts every month</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check size={15} className="shrink-0 text-primary" aria-hidden="true" />
                    <span>All 12 Link-in-Bio themes included</span>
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
                  <h3 className="text-lg font-medium text-[var(--color-text-accent)]">
                    Creator Unlimited
                  </h3>
                  <span className="font-mono-meta text-xs text-[var(--color-text-accent)]">
                    One-time payment
                  </span>
                </div>
                <div className="flex items-baseline gap-2.5">
                  <p className="text-5xl font-medium tabular-nums">$29</p>
                  <span className="text-sm text-secondary">paid once</span>
                </div>
                <ul className="flex flex-col gap-2.5 border-t border-border pt-5 text-sm text-secondary">
                  <li className="flex items-center gap-2.5">
                    <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span>Up to {unlimited.maxIgAccounts} Instagram accounts</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span>Unlimited DMs and scheduled posts</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span>Follow-Gate &amp; up to {unlimited.maxPublicReplies} reply variations</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span>Custom Bio colors, zero DM branding, {unlimited.analyticsMaxDays}-day analytics</span>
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

          <div className="overflow-x-auto border-t border-border pt-2">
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
      </section>

      {/* Open hairline FAQ accordion (no heavy card slabs) */}
      <section
        ref={faqReveal.ref}
        className={`reveal-block border-t border-border bg-surface py-20 md:py-24 ${
          faqReveal.revealed ? 'is-revealed' : ''
        }`}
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
      </section>

      {/* Quiet final conversion strip */}
      <section className="border-t border-border py-20">
        <div className="site-container flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-xl">
            <h2 className="site-section-h2">
              Your first rule takes 60 seconds
            </h2>
            <p className="mt-2 text-secondary">
              Free Starter includes 2,500 DMs and 15 scheduled posts every month. Sign in with Instagram, Google, or email.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a href={SIGNUP_URL} className="site-btn-primary">
              Start free
              <ArrowRight size={16} aria-hidden="true" />
            </a>
            <a href={LOGIN_URL} className="site-btn-secondary">
              Sign in
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
