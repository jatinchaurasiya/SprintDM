import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  Globe,
  Instagram,
  ShieldCheck,
} from 'lucide-react';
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

const ARCHITECTURE_PILLARS = [
  {
    icon: Instagram,
    title: 'Direct Instagram Login',
    detail: 'Connect Creator or Business accounts without linking a Facebook Page.',
  },
  {
    icon: ShieldCheck,
    title: 'Meta hourly pacing',
    detail: `Built-in ${META_PRIVATE_REPLY_HOURLY_SAFE_LIMIT} DM/hr and ${META_PUBLIC_REPLY_HOURLY_SAFE_LIMIT} public reply/hr safety queue.`,
  },
  {
    icon: Clock,
    title: 'Ephemeral R2 media',
    detail: 'Scheduled Reels stage directly and auto-delete once published.',
  },
  {
    icon: Globe,
    title: 'Edge Link-in-Bio',
    detail: 'Sub-second sprintdm.site/@username profiles with click analytics.',
  },
] as const;

const COMPARISON_ROWS = [
  {
    capability: 'Pricing structure',
    sprintdm: '$0 free tier, or $29 paid once',
    monthly: 'Recurring monthly fee per contact or account',
  },
  {
    capability: 'Monthly free DMs',
    sprintdm: `${PLAN_POLICIES.free.monthlyDmLimit?.toLocaleString()} DMs and ${PLAN_POLICIES.free.monthlyPostLimit} scheduled posts`,
    monthly: 'Tight monthly contact caps or trial limits',
  },
  {
    capability: 'Instagram connection',
    sprintdm: 'Direct Instagram Login OAuth (no Facebook Page)',
    monthly: 'Often requires Business Portfolio & Page setup',
  },
  {
    capability: 'Follow-Gate, Email & Reminders',
    sprintdm: 'All three playbooks built into one rule editor',
    monthly: 'Locked to higher recurring tiers or add-ons',
  },
  {
    capability: 'Scheduler & Link-in-Bio',
    sprintdm: 'Content calendar + 12 Link-in-Bio themes included',
    monthly: 'Paid separately on third-party tools',
  },
] as const;

export function HomePage() {
  const free = PLAN_POLICIES.free;
  const unlimited = PLAN_POLICIES.lifetime;

  return (
    <>
      {/* Hero with Nano Banana optical prism backdrop + live rule simulator */}
      <section className="site-hero-section py-10 md:py-16">
        <div className="site-hero-backdrop" aria-hidden="true">
          <img
            src="/images/hero-prism-scene.webp"
            alt=""
            width={1344}
            height={756}
            fetchPriority="high"
            className="site-hero-img site-hero-img-dark"
          />
          <img
            src="/images/hero-prism-scene-light.webp"
            alt=""
            width={1344}
            height={756}
            fetchPriority="high"
            className="site-hero-img site-hero-img-light"
          />
          <div className="site-hero-scrim" />
        </div>

        <div className="site-container site-hero-grid">
          <div className="flex flex-col gap-6">
            <h1 className="site-display-h1">
              Turn Instagram comments into instant DMs
            </h1>
            <p className="max-w-xl text-lg text-secondary md:text-xl">
              Automate replies, verify followers, capture emails, schedule Reels, and host{' '}
              <span className="font-mono-meta font-medium text-primary">
                sprintdm.site/@username
              </span>
              .
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <a href={SIGNUP_URL} className="site-btn-primary">
                Start free
                <ArrowRight size={16} aria-hidden="true" />
              </a>
              <Link to="/pricing" className="site-btn-secondary">
                Compare pricing ($0 &amp; $29)
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-4 text-sm text-secondary">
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

          <div>
            <SitePhoneSimulator />
          </div>
        </div>
      </section>

      {/* Architectural trust strip */}
      <section className="bg-surface py-10">
        <div className="site-container site-card-grid-4">
          {ARCHITECTURE_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-[var(--color-text-accent)]">
                  <Icon size={16} strokeWidth={1.6} aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-primary">{item.title}</h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-secondary">
                    {item.detail}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive Product Workbench */}
      <ProductWorkbenchSection />

      {/* 12-Theme Link-in-Bio Studio */}
      <BioStudioShowcase />

      {/* Pricing & Monthly SaaS Tax Comparison */}
      <section className="border-t border-border py-16 md:py-24">
        <div className="site-container flex flex-col gap-12">
          <div className="max-w-2xl">
            <h2 className="site-section-h2">
              Simple pricing without monthly contact taxes
            </h2>
            <p className="mt-3 text-secondary">
              Start free with generous monthly limits, or upgrade once for $29 to remove caps across three Instagram accounts.
            </p>
          </div>

          <div className="site-card-grid-2">
            <article className="site-card flex flex-col justify-between gap-6 p-6 md:p-8">
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">Free Starter</h3>
                  <span className="rounded-md bg-muted px-2.5 py-1 text-xs font-medium text-secondary">
                    No card required
                  </span>
                </div>
                <p className="text-4xl font-semibold tabular-nums">$0</p>
                <ul className="flex flex-col gap-2.5 border-t border-border pt-4 text-sm text-secondary">
                  <li className="flex items-center gap-2">
                    <Check size={15} className="shrink-0 text-primary" aria-hidden="true" />
                    <span>{free.maxIgAccounts} Instagram Creator or Business account</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={15} className="shrink-0 text-primary" aria-hidden="true" />
                    <span>{free.monthlyDmLimit?.toLocaleString()} automated DMs per month</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={15} className="shrink-0 text-primary" aria-hidden="true" />
                    <span>{free.monthlyPostLimit} scheduled posts per month</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={15} className="shrink-0 text-primary" aria-hidden="true" />
                    <span>All 12 Link-in-Bio themes at sprintdm.site/@username</span>
                  </li>
                </ul>
              </div>
              <a href={SIGNUP_URL} className="site-btn-secondary w-full">
                Create free account
              </a>
            </article>

            <article className="site-card-accent flex flex-col justify-between gap-6 p-6 md:p-8">
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-[var(--color-text-accent)]">
                    Creator Unlimited
                  </h3>
                  <span className="rounded-md bg-[var(--color-accent-muted)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-accent)]">
                    One-time payment
                  </span>
                </div>
                <div className="flex items-baseline gap-2">
                  <p className="text-4xl font-semibold tabular-nums">$29</p>
                  <span className="text-sm text-secondary">pay once, keep access</span>
                </div>
                <ul className="flex flex-col gap-2.5 border-t border-border pt-4 text-sm text-secondary">
                  <li className="flex items-center gap-2">
                    <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span>Up to {unlimited.maxIgAccounts} Instagram accounts</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span>Unlimited automated DMs and scheduled posts</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span>2-Step Follow-Gate and up to {unlimited.maxPublicReplies} public reply variations</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span>Custom Bio accent colors, zero DM branding, and {unlimited.analyticsMaxDays}-day analytics</span>
                  </li>
                </ul>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <a href={SIGNUP_URL} className="site-btn-primary flex-1">
                  Start free, upgrade anytime
                </a>
                <Link to="/pricing" className="site-btn-secondary">
                  Full comparison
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
                  <th>Typical monthly DM tools</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.capability}>
                    <td className="font-medium text-primary">{row.capability}</td>
                    <td className="text-primary">{row.sprintdm}</td>
                    <td className="text-secondary">{row.monthly}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* FAQs */}
      <section className="border-t border-border bg-surface py-16 md:py-20">
        <div className="site-container flex flex-col gap-8">
          <div className="max-w-2xl">
            <h2 className="site-section-h2">Frequently asked questions</h2>
          </div>
          <div className="flex flex-col gap-3">
            {HOME_FAQS.map((faq) => (
              <details key={faq.question} className="site-faq-item group">
                <summary className="site-faq-summary">
                  <span>{faq.question}</span>
                  <ChevronDown
                    size={16}
                    className="shrink-0 text-secondary transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="border-t border-border px-5 py-4 text-sm leading-relaxed text-secondary">
                  {faq.answer}
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="border-t border-border py-16 md:py-20">
        <div className="site-container flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-xl">
            <h2 className="site-section-h2">
              Launch your first Instagram rule in 60 seconds
            </h2>
            <p className="mt-2 text-secondary">
              Free Starter includes 2,500 automated DMs and 15 scheduled posts every month. Sign in with Instagram, Google, or email.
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
