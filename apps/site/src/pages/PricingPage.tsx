import { Link } from 'react-router-dom';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';
import { PLAN_POLICIES } from '@sprintdm/shared';
import { PRICING_FAQS } from '../seo/metadata';
import { SIGNUP_URL } from '../lib/urls';

export function PricingPage() {
  const free = PLAN_POLICIES.free;
  const unlimited = PLAN_POLICIES.lifetime;

  const rows = [
    {
      feature: 'Connected Instagram accounts',
      free: `${free.maxIgAccounts} account`,
      unlimited: `Up to ${unlimited.maxIgAccounts} accounts`,
    },
    {
      feature: 'Automated DMs per month',
      free: `${free.monthlyDmLimit?.toLocaleString()} DMs / month`,
      unlimited: 'Unlimited',
    },
    {
      feature: 'Scheduled posts & Reels per month',
      free: `${free.monthlyPostLimit} posts / month`,
      unlimited: 'Unlimited',
    },
    {
      feature: 'Premade playbooks (Email capture & Link + Reminder)',
      free: 'Included',
      unlimited: 'Included',
    },
    {
      feature: 'Public comment reply variations',
      free: `Up to ${free.maxPublicReplies} variations`,
      unlimited: `Up to ${unlimited.maxPublicReplies} variations`,
    },
    {
      feature: '2-Step Follow-Gate verification',
      free: 'Not included',
      unlimited: 'Included',
    },
    {
      feature: 'Target scope (Specific, Next upload, Every post/Story/Reel)',
      free: 'Included',
      unlimited: 'Included',
    },
    {
      feature: 'Link-in-Bio on sprintdm.site/@username',
      free: 'All 12 preset themes',
      unlimited: 'All 12 preset themes + custom accent color',
    },
    {
      feature: 'DM branding footer',
      free: 'Includes "Sent via SprintDM"',
      unlimited: 'Removed',
    },
    {
      feature: 'Analytics history',
      free: `${free.analyticsMaxDays} days`,
      unlimited: `${unlimited.analyticsMaxDays} days`,
    },
  ];

  return (
    <div className="py-12 md:py-16">
      <div className="site-container flex flex-col gap-12">
        <div className="max-w-2xl">
          <h1 className="site-display-h1">
            Simple creator pricing with zero monthly tax
          </h1>
          <p className="mt-4 text-lg text-secondary">
            Start with Free Starter ($0/month). Upgrade once for $29 when you need Follow-Gate, multiple accounts, and unlimited volume.
          </p>
        </div>

        <div className="site-card-grid-2">
          <article className="site-card flex flex-col justify-between gap-6 p-6 md:p-8">
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold">Free Starter</h2>
                <span className="rounded-md bg-muted px-2.5 py-1 text-xs font-medium text-secondary">
                  Always free
                </span>
              </div>
              <p className="text-4xl font-semibold tabular-nums">$0</p>
              <p className="text-sm text-secondary">
                Everything a solo creator needs to automate Reels, stories, capture leads, and publish a Link-in-Bio page.
              </p>
              <ul className="flex flex-col gap-2.5 border-t border-border pt-4 text-sm text-secondary">
                <li className="flex items-center gap-2">
                  <Check size={15} className="shrink-0 text-primary" aria-hidden="true" />
                  <span>{free.maxIgAccounts} Instagram Creator or Business account</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check size={15} className="shrink-0 text-primary" aria-hidden="true" />
                  <span>{free.monthlyDmLimit?.toLocaleString()} automated DMs every month</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check size={15} className="shrink-0 text-primary" aria-hidden="true" />
                  <span>{free.monthlyPostLimit} scheduled posts per month</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check size={15} className="shrink-0 text-primary" aria-hidden="true" />
                  <span>Specific, Next upload, and Every Post, Story &amp; Reel rules</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check size={15} className="shrink-0 text-primary" aria-hidden="true" />
                  <span>All 12 Link-in-Bio themes at sprintdm.site/@username</span>
                </li>
              </ul>
            </div>
            <a href={SIGNUP_URL} className="site-btn-secondary w-full">
              Start free
            </a>
          </article>

          <article className="site-card-accent flex flex-col justify-between gap-6 p-6 md:p-8">
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold text-[var(--color-text-accent)]">
                  Creator Unlimited
                </h2>
                <span className="rounded-md bg-[var(--color-accent-muted)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-accent)]">
                  One-time
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <p className="text-4xl font-semibold tabular-nums">$29</p>
                <span className="text-sm text-secondary">one-time payment via Dodo Payments</span>
              </div>
              <p className="text-sm text-secondary">
                Pay once and remove monthly caps, unlock Follow-Gate growth loops, and connect up to 3 accounts.
              </p>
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
                  <span>2-Step Follow-Gate follower verification</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                  <span>Up to {unlimited.maxPublicReplies} public reply variations &amp; custom Bio accent colors</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                  <span>No DM branding footer &amp; {unlimited.analyticsMaxDays}-day analytics</span>
                </li>
              </ul>
            </div>
            <a href={SIGNUP_URL} className="site-btn-primary w-full">
              Get started and upgrade inside billing
              <ArrowRight size={16} aria-hidden="true" />
            </a>
          </article>
        </div>

        <section className="flex flex-col gap-4">
          <h2 className="site-section-h2">Full feature comparison</h2>
          <div className="site-card overflow-x-auto">
            <table className="site-table">
              <thead>
                <tr>
                  <th>Capability</th>
                  <th>Free Starter ($0)</th>
                  <th>Creator Unlimited ($29 once)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.feature}>
                    <td className="font-medium text-primary">{row.feature}</td>
                    <td className="text-secondary">{row.free}</td>
                    <td className="text-primary">{row.unlimited}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="site-section-h2">Pricing questions</h2>
          <div className="flex flex-col gap-3">
            {PRICING_FAQS.map((faq) => (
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
        </section>

        <div className="site-card flex flex-col items-start justify-between gap-4 p-6 md:flex-row md:items-center">
          <div>
            <h2 className="text-xl font-semibold">Want to explore the tools first</h2>
            <p className="mt-1 text-sm text-secondary">
              See how Comment-to-DM, Follow-Gate, Playbooks, and Link-in-Bio work together.
            </p>
          </div>
          <Link to="/features" className="site-btn-secondary">
            Explore all features
          </Link>
        </div>
      </div>
    </div>
  );
}
