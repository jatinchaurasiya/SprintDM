import { Link } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { PLAN_POLICIES } from '@sprintdm/shared';
import { SIGNUP_URL } from '../lib/urls';

export type FeatureSlug =
  | 'comment-to-dm'
  | 'story-replies'
  | 'follow-gate'
  | 'scheduler'
  | 'link-in-bio';

interface FeatureDetailData {
  title: string;
  lead: string;
  highlights: string[];
  workflow: Array<{ title: string; detail: string }>;
  planNote: string;
  related: Array<{ to: string; label: string }>;
}

const FEATURE_DATA: Record<FeatureSlug, FeatureDetailData> = {
  'comment-to-dm': {
    title: 'Instagram Comment-to-DM Automation',
    lead: 'Turn comments on Reels and Instagram posts into automated public replies, instant DM link cards, and timed click reminders.',
    highlights: [
      'Match keywords using exact match, contains, or any comment',
      'Target a specific post/Reel, auto-bind your next upload, or cover every post, Story & Reel',
      `Rotate up to ${PLAN_POLICIES.free.maxPublicReplies} public reply variations free (up to ${PLAN_POLICIES.lifetime.maxPublicReplies} on Creator Unlimited)`,
      'Includes Link + Reminder playbook to nudge commenters if they miss your link',
    ],
    workflow: [
      {
        title: '1. Pick your Reel, next upload, or global scope',
        detail:
          'Load recent Instagram posts and Reels inside the rule builder or bind rules automatically to your next publish.',
      },
      {
        title: '2. Set keywords and reply variations',
        detail:
          'Choose trigger words such as GUIDE or LINK, configure randomized public replies, and write your DM message and button URL.',
      },
      {
        title: '3. Instant delivery via webhooks',
        detail:
          'When someone comments, SprintDM receives the Meta webhook, deduplicates retries, posts a public reply, and sends the DM.',
      },
    ],
    planNote: `Included in Free Starter (${PLAN_POLICIES.free.monthlyDmLimit?.toLocaleString()} DMs/month) and unlimited in Creator Unlimited ($29 one-time).`,
    related: [
      { to: '/features/follow-gate', label: 'Pair with 2-Step Follow-Gate' },
      { to: '/features/story-replies', label: 'Automate Story replies & emails' },
    ],
  },
  'story-replies': {
    title: 'Story Reply, Email Capture & DM Keywords',
    lead: 'Send instant automated links whenever viewers react or reply to Stories, collect email leads inside DMs, or trigger on DM keywords.',
    highlights: [
      'Handles both Story reactions/replies and direct inbox DM keyword triggers',
      'Freebie for Email playbook captures and validates emails in DM with CSV export',
      'Built-in per-sender cooldown and deduplication prevent repeat DM loops',
      'Activity logs record every triggered DM and captured lead for 30 days',
    ],
    workflow: [
      {
        title: '1. Select Story, DM, or Email Capture playbook',
        detail:
          'Create a rule triggered by Story replies/reactions or incoming direct messages matching your keywords.',
      },
      {
        title: '2. Customize your prompt and link card',
        detail:
          'Optionally ask for an email address before delivering your freebie, and attach CTA link buttons inside Instagram DM.',
      },
      {
        title: '3. Export leads and track conversions',
        detail:
          'Inspect DMs sent, captured emails, and Follow-Gate outcomes by rule inside Analytics.',
      },
    ],
    planNote: `Story replies, DM keywords, and Email Capture are available on both Free Starter (${PLAN_POLICIES.free.monthlyDmLimit?.toLocaleString()} DMs/mo) and Creator Unlimited ($29 one-time).`,
    related: [
      { to: '/features/comment-to-dm', label: 'Comment-to-DM automation' },
      { to: '/features/link-in-bio', label: 'Publish Link-in-Bio' },
    ],
  },
  'follow-gate': {
    title: '2-Step Instagram Follow-Gate Verification',
    lead: 'Check whether a commenter already follows your Instagram account before delivering your exclusive link.',
    highlights: [
      'Uses Meta Graph API is_user_follow_business verification after user tap consent',
      'Sends a polite prompt first, then delivers your exclusive DM link automatically once verified',
      'If the user has not followed yet, reminds them to follow and tap again to verify',
      'Works across Comment-to-DM, Story reply, and DM keyword automations',
    ],
    workflow: [
      {
        title: '1. Commenter triggers your rule',
        detail:
          'Instead of dropping your link blindly, SprintDM sends your Follow-Gate prompt with a verification button.',
      },
      {
        title: '2. User taps to verify',
        detail:
          'SprintDM receives the postback event and checks follower status via the Instagram Graph API.',
      },
      {
        title: '3. Followers receive the link',
        detail:
          'Confirmed followers receive your DM immediately; non-followers are guided to follow and retry.',
      },
    ],
    planNote:
      'Follow-Gate verification is included in Creator Unlimited ($29 one-time payment) alongside unlimited DMs.',
    related: [
      { to: '/pricing', label: 'Compare Free vs $29 Creator Unlimited' },
      { to: '/features/comment-to-dm', label: 'See Comment-to-DM workflow' },
    ],
  },
  scheduler: {
    title: 'Content Calendar & Reel Scheduler',
    lead: 'Plan images, Reels, and carousels on a visual calendar, auto-attach DM rules, and let SprintDM publish automatically.',
    highlights: [
      'Visual monthly Content Calendar alongside queue status and live published IG media',
      'Supports IMAGE, REELS, and CAROUSEL publishing directly via Meta Content Publish API',
      'Direct-to-Cloudflare-R2 upload staging with automatic deletion after publish or cancel',
      'Auto-attach an active Comment-to-DM rule when your scheduled post goes live',
    ],
    workflow: [
      {
        title: '1. Upload media and pick a calendar date',
        detail:
          'Select your image or MP4 Reel, write your caption, attach an optional DM rule, and choose a future publish slot.',
      },
      {
        title: '2. Ephemeral R2 staging',
        detail:
          'Media uploads directly via presigned R2 URL without buffering through fragile client memory.',
      },
      {
        title: '3. Automatic publish and cleanup',
        detail:
          'At your scheduled minute, SprintDM publishes the Instagram container, binds your rule, and deletes staged R2 media.',
      },
    ],
    planNote: `Free Starter includes ${PLAN_POLICIES.free.monthlyPostLimit} scheduled posts per month; Creator Unlimited ($29 one-time) removes all scheduling limits.`,
    related: [
      { to: '/features/comment-to-dm', label: 'Attach Comment-to-DM rules' },
      { to: '/pricing', label: 'View plan limits' },
    ],
  },
  'link-in-bio': {
    title: '12-Theme Link-in-Bio on sprintdm.site/@username',
    lead: 'Publish a fast, edge-rendered Link-in-Bio page at sprintdm.site/@username with twelve curated themes and click analytics.',
    highlights: [
      'Clean creator handle URL hosted directly at sprintdm.site/@username',
      '12 built-in themes: 6 creator templates (Portrait, Signature, Vinyl, Window, Lilac, Zine) + 6 minimal themes (Ink, Paper, Editorial, Dusk, Forest, Mono)',
      'Up to 20 ordered action links and 13 social platforms with brand icons',
      'Bot-filtered view counts and per-link click tracking rolled up into Analytics',
    ],
    workflow: [
      {
        title: '1. Claim your @username',
        detail:
          'Check handle availability in real time and preview how your URL looks on mobile.',
      },
      {
        title: '2. Pick from 12 themes and add links',
        detail:
          'Choose from creator templates or minimal themes, add social icons, and test your exact layout in the iPhone preview.',
      },
      {
        title: '3. Share sprintdm.site/@username',
        detail:
          'Every click passes through fast edge tracking before redirecting visitors straight to your destination.',
      },
    ],
    planNote:
      'Link-in-Bio with all 12 preset themes is free for every creator; custom accent colors are included in Creator Unlimited ($29 one-time).',
    related: [
      { to: '/features/comment-to-dm', label: 'Send links via Comment-to-DM' },
      { to: '/pricing', label: 'Compare plans' },
    ],
  },
};

export function FeatureDetailPage({ feature }: { feature: FeatureSlug }) {
  const data = FEATURE_DATA[feature];

  return (
    <div className="py-12 md:py-16">
      <div className="site-container flex flex-col gap-12">
        <div className="flex max-w-3xl flex-col gap-4">
          <h1 className="site-display-h1">{data.title}</h1>
          <p className="text-lg text-secondary">{data.lead}</p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <a href={SIGNUP_URL} className="site-btn-primary">
              Start free
              <ArrowRight size={16} aria-hidden="true" />
            </a>
            <Link to="/pricing" className="site-btn-secondary">
              See pricing
            </Link>
          </div>
        </div>

        <section className="site-card p-6 md:p-8">
          <h2 className="text-xl font-semibold">Key capabilities</h2>
          <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {data.highlights.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm text-secondary">
                <Check
                  size={16}
                  className="mt-0.5 shrink-0 text-[var(--color-text-accent)]"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col gap-6">
          <h2 className="site-section-h2">How it works</h2>
          <div className="site-card-grid-3">
            {data.workflow.map((step) => (
              <article key={step.title} className="site-card flex flex-col gap-2.5 p-6">
                <h3 className="text-base font-semibold">{step.title}</h3>
                <p className="text-sm leading-relaxed text-secondary">{step.detail}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="site-card flex flex-col justify-between gap-6 p-6 md:flex-row md:items-center md:p-8">
          <div className="max-w-xl">
            <h2 className="text-lg font-semibold">Plan availability</h2>
            <p className="mt-1 text-sm text-secondary">{data.planNote}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {data.related.map((rel) => (
              <Link key={rel.to} to={rel.to} className="site-btn-secondary">
                {rel.label}
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
