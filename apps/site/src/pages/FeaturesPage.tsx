import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Link2,
  Lock,
  MessageSquareMore,
  Sparkles,
} from 'lucide-react';
import { SIGNUP_URL } from '../lib/urls';

const FEATURES = [
  {
    to: '/features/comment-to-dm',
    title: 'Instagram Comment-to-DM Automation',
    summary:
      'Trigger DMs from comments on specific Reels, auto-bind your next upload, or run across every post, Story & Reel with rotated public replies and click reminders.',
    icon: MessageSquareMore,
  },
  {
    to: '/features/story-replies',
    title: 'Story Reply, Email Capture & DM Keywords',
    summary:
      'Respond when viewers react or reply to Stories, capture lead emails straight inside DMs with CSV export, or trigger workflows from direct keyword messages.',
    icon: Sparkles,
  },
  {
    to: '/features/follow-gate',
    title: '2-Step Follow-Gate Verification',
    summary:
      'Turn engagement into followers by checking follower status via Meta Graph API before sending your guide, template, or link.',
    icon: Lock,
  },
  {
    to: '/features/scheduler',
    title: 'Content Calendar & Reel Scheduler',
    summary:
      'Plan Posts, Reels, and Carousels on a visual calendar, auto-attach DM automation rules on publish, and keep temporary uploads clean automatically.',
    icon: Calendar,
  },
  {
    to: '/features/link-in-bio',
    title: '12-Theme Link-in-Bio on sprintdm.site',
    summary:
      'Publish a fast, edge-rendered Link-in-Bio page at sprintdm.site/@username with 12 editorial & minimal themes, 13 social icons, and click analytics.',
    icon: Link2,
  },
];

export function FeaturesPage() {
  return (
    <div className="py-12 md:py-16">
      <div className="site-container flex flex-col gap-12">
        <div className="max-w-2xl">
          <h1 className="site-display-h1">
            Instagram automation tools built for speed and compliance
          </h1>
          <p className="mt-4 text-lg text-secondary">
            Every SprintDM workflow connects through official Instagram Login OAuth and Meta Graph API webhooks without complicated flow trees or monthly SaaS pricing.
          </p>
        </div>

        <div className="site-card-grid-2">
          {FEATURES.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.to} to={item.to} className="site-card-link">
                <div className="flex flex-col gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-[var(--color-text-accent)]">
                    <Icon size={18} strokeWidth={1.7} aria-hidden="true" />
                  </span>
                  <h2 className="text-xl font-semibold">{item.title}</h2>
                  <p className="text-sm leading-relaxed text-secondary">
                    {item.summary}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-text-accent)]">
                  Explore feature
                  <ArrowRight size={14} aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>

        <div className="site-studio-panel flex flex-col items-start justify-between gap-4 p-6 md:flex-row md:items-center md:p-8">
          <div>
            <h2 className="text-xl font-semibold">
              Ready to try SprintDM on your Instagram account
            </h2>
            <p className="mt-1 text-sm text-[var(--color-studio-secondary)]">
              Free Starter includes 2,500 DMs and 15 scheduled posts every month.
            </p>
          </div>
          <a href={SIGNUP_URL} className="site-btn-primary">
            Start free
            <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}
