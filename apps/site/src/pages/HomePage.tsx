import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  Link2,
  Lock,
  MessageSquareMore,
  Sparkles,
} from 'lucide-react';
import { PLAN_POLICIES } from '@sprintdm/shared';
import { HOME_FAQS } from '../seo/metadata';
import { SIGNUP_URL, LOGIN_URL } from '../lib/urls';
import { SitePhoneSimulator } from '../components/SitePhoneSimulator';

const FEATURE_CARDS = [
  {
    to: '/features/comment-to-dm',
    title: 'Comment-to-DM automation',
    description:
      'Match exact, contains, or any comment on posts and Reels, post randomized public replies, and send your link in DM automatically.',
    icon: MessageSquareMore,
  },
  {
    to: '/features/story-replies',
    title: 'Story replies & DM keywords',
    description:
      'Turn Instagram Story reactions, Story replies, and direct keyword messages into instant automated responses.',
    icon: Sparkles,
  },
  {
    to: '/features/follow-gate',
    title: '2-Step Follow-Gate',
    description:
      'Verify follower status through Meta Graph API before unlocking exclusive downloads, guides, or links.',
    icon: Lock,
  },
  {
    to: '/features/scheduler',
    title: 'Post, Reel & Carousel scheduler',
    description:
      'Upload images or Reels, pick publish times ahead, and publish straight to Instagram without third-party clutter.',
    icon: Calendar,
  },
  {
    to: '/features/link-in-bio',
    title: 'Link-in-Bio on sprintdm.site',
    description:
      'Claim sprintdm.site/@username with six curated themes, social links, and real-time click analytics.',
    icon: Link2,
  },
];

const WORKFLOW_STEPS = [
  {
    step: '1',
    title: 'Connect Instagram in 60 seconds',
    body: 'Sign in directly with official Instagram Login OAuth. Creator and Business accounts work without linking a Facebook Page.',
  },
  {
    step: '2',
    title: 'Pick a post and keyword',
    body: 'Choose a Reel, post, story trigger, or DM keyword, write your public reply variations, and attach your DM button link.',
  },
  {
    step: '3',
    title: 'Deliver DMs and track clicks',
    body: 'SprintDM replies under official hourly Meta rate limits and logs DMs sent, Follow-Gate passes, and Link-in-Bio clicks.',
  },
];

export function HomePage() {
  const free = PLAN_POLICIES.free;
  const unlimited = PLAN_POLICIES.lifetime;

  return (
    <>
      {/* Hero */}
      <section className="py-12 md:py-20">
        <div className="site-container site-hero-grid">
          <div className="flex flex-col gap-6">
            <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">
              Turn Instagram comments and story replies into DMs
            </h1>
            <p className="max-w-xl text-lg text-secondary">
              Automate comment-to-DM replies, verify followers with Follow-Gate, schedule Reels, and publish your Link-in-Bio on{' '}
              <span className="font-medium text-primary">sprintdm.site</span>.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <a href={SIGNUP_URL} className="site-btn-primary">
                Start free
                <ArrowRight size={16} aria-hidden="true" />
              </a>
              <Link to="/pricing" className="site-btn-secondary">
                See pricing ($0 &amp; $29)
              </Link>
            </div>

            <ul className="flex flex-col gap-2.5 pt-1 text-sm text-secondary">
              <li className="flex items-center gap-2.5">
                <Check size={16} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                <span>{free.monthlyDmLimit?.toLocaleString()} automated DMs and {free.monthlyPostLimit} scheduled posts free every month</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check size={16} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                <span>Direct Instagram Login OAuth with no Facebook Page or ad account needed</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check size={16} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                <span>One-time $29 Creator Unlimited upgrade instead of monthly SaaS fees</span>
              </li>
            </ul>
          </div>

          <div>
            <SitePhoneSimulator />
          </div>
        </div>
      </section>

      {/* How a rule runs */}
      <section className="border-t border-border bg-surface py-16">
        <div className="site-container flex flex-col gap-10">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold md:text-3xl">
              From Instagram comment to link click in three steps
            </h2>
            <p className="mt-2 text-secondary">
              Built for creators and small teams who want reliable Instagram automation without bloated flow builders.
            </p>
          </div>

          <div className="site-card-grid-3">
            {WORKFLOW_STEPS.map((item) => (
              <article key={item.step} className="site-card flex flex-col gap-3 p-6">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-sm font-semibold text-primary">
                  {item.step}
                </span>
                <h3 className="text-lg font-semibold">{item.title}</h3>
                <p className="text-sm leading-relaxed text-secondary">{item.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Core features grid */}
      <section className="border-t border-border py-16">
        <div className="site-container flex flex-col gap-10">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-semibold md:text-3xl">
                Every tool creators use to grow from Instagram comments
              </h2>
              <p className="mt-2 text-secondary">
                Explore each workflow built on official Meta Instagram Graph API webhooks.
              </p>
            </div>
            <Link to="/features" className="site-btn-secondary w-fit">
              View all features
            </Link>
          </div>

          <div className="site-card-grid-3">
            {FEATURE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <Link key={card.to} to={card.to} className="site-card-link">
                  <div className="flex flex-col gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-[var(--color-text-accent)]">
                      <Icon size={18} strokeWidth={1.7} aria-hidden="true" />
                    </span>
                    <h3 className="text-lg font-semibold">{card.title}</h3>
                    <p className="text-sm leading-relaxed text-secondary">
                      {card.description}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-text-accent)]">
                    Learn more
                    <ArrowRight size={14} aria-hidden="true" />
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pricing Snapshot */}
      <section className="border-t border-border bg-surface py-16">
        <div className="site-container flex flex-col gap-10">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold md:text-3xl">
              Simple pricing with zero monthly subscription trap
            </h2>
            <p className="mt-2 text-secondary">
              Start free with generous monthly limits, or unlock unlimited automation with a single $29 payment.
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
                <p className="text-3xl font-semibold">$0</p>
                <ul className="flex flex-col gap-2.5 border-t border-border pt-4 text-sm text-secondary">
                  <li className="flex items-center gap-2">
                    <Check size={15} className="shrink-0 text-primary" aria-hidden="true" />
                    <span>{free.maxIgAccounts} Instagram account</span>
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
                    <span>Link-in-Bio at sprintdm.site/@username</span>
                  </li>
                </ul>
              </div>
              <a href={SIGNUP_URL} className="site-btn-secondary w-full">
                Create free account
              </a>
            </article>

            <article className="site-card flex flex-col justify-between gap-6 border-[var(--color-accent)] p-6 md:p-8">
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
                  <p className="text-3xl font-semibold">$29</p>
                  <span className="text-sm text-secondary">pay once, keep access</span>
                </div>
                <ul className="flex flex-col gap-2.5 border-t border-border pt-4 text-sm text-secondary">
                  <li className="flex items-center gap-2">
                    <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span>Up to {unlimited.maxIgAccounts} Instagram accounts</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span>Unlimited DMs and scheduled posts</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span>Follow-Gate verification and Any-Post rules</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span>Custom Link-in-Bio accent colors &amp; {unlimited.analyticsMaxDays}-day analytics</span>
                  </li>
                </ul>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <a href={SIGNUP_URL} className="site-btn-primary flex-1">
                  Start free, upgrade anytime
                </a>
                <Link to="/pricing" className="site-btn-secondary">
                  Compare plans
                </Link>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* FAQs */}
      <section className="border-t border-border py-16">
        <div className="site-container flex flex-col gap-8">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold md:text-3xl">
              Frequently asked questions
            </h2>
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
      <section className="border-t border-border bg-surface py-16">
        <div className="site-container flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-xl">
            <h2 className="text-2xl font-semibold md:text-3xl">
              Launch your first Instagram rule in under a minute
            </h2>
            <p className="mt-2 text-secondary">
              Free Starter includes 2,500 DMs every month. Sign in with Instagram, Google, or email.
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
