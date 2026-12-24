import { DOMAIN_CONFIG } from '@sprintdm/shared';

export interface RouteSeoMeta {
  path: string;
  title: string;
  description: string;
  robots: 'index, follow' | 'noindex, nofollow';
  ogType: 'website' | 'article';
  changefreq: 'weekly' | 'monthly';
  priority: string;
  breadcrumbs?: Array<{ name: string; path: string }>;
  jsonLd?: Array<Record<string, unknown>>;
}

const SITE_URL = DOMAIN_CONFIG.siteUrl;
const OG_IMAGE = `${SITE_URL}/og-image.png`;

export const HOME_FAQS = [
  {
    question: 'Do I need a Facebook Page or ad account to use SprintDM?',
    answer:
      'No. SprintDM uses official Instagram Login OAuth for Instagram Creator and Business accounts, so you connect your Instagram handle directly without linking a Facebook Page or ad account.',
  },
  {
    question: 'What is included in the Free Starter plan?',
    answer:
      'Free Starter is $0 and includes 1 Instagram account, 2,500 automated DMs per month, 15 scheduled posts per month, comment/story/DM keyword rules, premade playbooks, and a Link-in-Bio page on sprintdm.site/@username with all 12 curated themes.',
  },
  {
    question: 'How does the $29 Creator Unlimited plan work?',
    answer:
      'Creator Unlimited is a one-time $29 payment with no recurring monthly subscription. It raises limits to 3 Instagram accounts, unlimited DMs and scheduled posts, Follow-Gate verification, up to 10 reply variations, custom Link-in-Bio accent colors, 365-day analytics, and removes SprintDM DM footer branding.',
  },
  {
    question: 'How does Instagram Follow-Gate verification work?',
    answer:
      'When someone comments or replies to trigger your rule, SprintDM sends a consent prompt checking is_user_follow_business via the official Meta Graph API. If they follow you, your link DM sends automatically; if not, they receive a prompt to follow first and tap to re-verify.',
  },
  {
    question: 'Can SprintDM capture emails and send click reminders?',
    answer:
      'Yes. You can launch the Freebie for Email playbook to ask for and export commenter emails directly inside Instagram DMs, or enable the Link + Reminder playbook to follow up automatically if a user has not tapped your link.',
  },
  {
    question: 'Is SprintDM safe for my Instagram account?',
    answer:
      'Yes. SprintDM uses official Meta Instagram Graph API webhooks and enforces built-in hourly private-reply and public-reply safety pacing alongside randomized reply variations.',
  },
];

export const PRICING_FAQS = [
  {
    question: 'Is Creator Unlimited really a one-time $29 payment?',
    answer:
      'Yes. You pay $29 once via Dodo Payments and keep Creator Unlimited features with no monthly subscription fee.',
  },
  {
    question: 'What happens if I exceed 2,500 DMs on the Free plan?',
    answer:
      'Automation pauses cleanly once your monthly free quota of 2,500 DMs is reached and resets automatically on the first day of the next month—or unlocks immediately if you upgrade to Creator Unlimited.',
  },
  {
    question: 'Can I connect multiple Instagram accounts?',
    answer:
      'Free Starter supports 1 Instagram account. Creator Unlimited supports up to 3 Instagram Creator or Business accounts under one workspace.',
  },
];

function buildFaqSchema(faqs: Array<{ question: string; answer: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: f.answer,
      },
    })),
  };
}

function buildBreadcrumbSchema(items: Array<{ name: string; path: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: `${SITE_URL}${item.path}`,
    })),
  };
}

const SOFTWARE_APP_SCHEMA = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'SprintDM',
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Web',
  url: SITE_URL,
  description:
    'Instagram comment-to-DM automation, story reply DMs, 2-step Follow-Gate verification, content scheduling, and creator Link-in-Bio pages.',
  offers: [
    {
      '@type': 'Offer',
      name: 'Free Starter',
      price: '0',
      priceCurrency: 'USD',
    },
    {
      '@type': 'Offer',
      name: 'Creator Unlimited',
      price: '29',
      priceCurrency: 'USD',
    },
  ],
};

export const PUBLIC_ROUTES: RouteSeoMeta[] = [
  {
    path: '/',
    title: 'SprintDM — Instagram Comment-to-DM Automation & Link-in-Bio',
    description:
      'Turn Instagram comments, story replies, and DMs into automated links. Includes 2-step Follow-Gate, Reel scheduler, and sprintdm.site/@username Link-in-Bio.',
    robots: 'index, follow',
    ogType: 'website',
    changefreq: 'weekly',
    priority: '1.0',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: 'SprintDM',
        url: SITE_URL,
        logo: `${SITE_URL}/android-chrome-512x512.png`,
        email: 'support@sprintdm.site',
      },
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'SprintDM',
        url: SITE_URL,
      },
      SOFTWARE_APP_SCHEMA,
      buildFaqSchema(HOME_FAQS),
    ],
  },
  {
    path: '/pricing',
    title: 'Pricing — Free ($0) & Creator Unlimited ($29 One-Time) | SprintDM',
    description:
      'Compare SprintDM Free Starter ($0, 2,500 DMs/mo) and Creator Unlimited ($29 one-time, no monthly fees, Follow-Gate, 3 Instagram accounts).',
    robots: 'index, follow',
    ogType: 'website',
    changefreq: 'weekly',
    priority: '0.9',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Pricing', path: '/pricing' },
    ],
    jsonLd: [
      SOFTWARE_APP_SCHEMA,
      buildFaqSchema(PRICING_FAQS),
      buildBreadcrumbSchema([
        { name: 'Home', path: '/' },
        { name: 'Pricing', path: '/pricing' },
      ]),
    ],
  },
  {
    path: '/features',
    title: 'Features — Instagram DM Automation, Scheduler & Bio | SprintDM',
    description:
      'Explore SprintDM features: Instagram Comment-to-DM automation, Story reply DMs, 2-Step Follow-Gate, Reel scheduler, and edge-rendered Link-in-Bio.',
    robots: 'index, follow',
    ogType: 'website',
    changefreq: 'weekly',
    priority: '0.9',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Features', path: '/features' },
    ],
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'SprintDM Features',
        url: `${SITE_URL}/features`,
      },
      buildBreadcrumbSchema([
        { name: 'Home', path: '/' },
        { name: 'Features', path: '/features' },
      ]),
    ],
  },
  {
    path: '/features/comment-to-dm',
    title: 'Instagram Comment-to-DM Automation | SprintDM',
    description:
      'Automatically reply to Instagram Reel and post comments with randomized public replies and instant DM links. Official Instagram Login API, 2,500 DMs free/mo.',
    robots: 'index, follow',
    ogType: 'article',
    changefreq: 'monthly',
    priority: '0.85',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Features', path: '/features' },
      { name: 'Comment-to-DM', path: '/features/comment-to-dm' },
    ],
    jsonLd: [
      SOFTWARE_APP_SCHEMA,
      buildBreadcrumbSchema([
        { name: 'Home', path: '/' },
        { name: 'Features', path: '/features' },
        { name: 'Comment-to-DM', path: '/features/comment-to-dm' },
      ]),
    ],
  },
  {
    path: '/features/story-replies',
    title: 'Instagram Story Reply & DM Keyword Automation | SprintDM',
    description:
      'Send automated DMs whenever followers react or reply to your Instagram Stories or message a keyword. Built for creators with rate-limit protection.',
    robots: 'index, follow',
    ogType: 'article',
    changefreq: 'monthly',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Features', path: '/features' },
      { name: 'Story Replies & DM Keywords', path: '/features/story-replies' },
    ],
    jsonLd: [
      SOFTWARE_APP_SCHEMA,
      buildBreadcrumbSchema([
        { name: 'Home', path: '/' },
        { name: 'Features', path: '/features' },
        { name: 'Story Replies & DM Keywords', path: '/features/story-replies' },
      ]),
    ],
  },
  {
    path: '/features/follow-gate',
    title: 'Instagram Follow-Gate Automation — Verify Followers First | SprintDM',
    description:
      'Grow Instagram followers with 2-Step Follow-Gate verification. Check follower status before sending exclusive guides, templates, or links via DM.',
    robots: 'index, follow',
    ogType: 'article',
    changefreq: 'monthly',
    priority: '0.85',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Features', path: '/features' },
      { name: 'Follow-Gate', path: '/features/follow-gate' },
    ],
    jsonLd: [
      SOFTWARE_APP_SCHEMA,
      buildBreadcrumbSchema([
        { name: 'Home', path: '/' },
        { name: 'Features', path: '/features' },
        { name: 'Follow-Gate', path: '/features/follow-gate' },
      ]),
    ],
  },
  {
    path: '/features/scheduler',
    title: 'Instagram Post, Reel & Carousel Scheduler | SprintDM',
    description:
      'Schedule Instagram Images, Reels, and Carousels ahead of time with ephemeral media staging and automatic publishing.',
    robots: 'index, follow',
    ogType: 'article',
    changefreq: 'monthly',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Features', path: '/features' },
      { name: 'Scheduler', path: '/features/scheduler' },
    ],
    jsonLd: [
      SOFTWARE_APP_SCHEMA,
      buildBreadcrumbSchema([
        { name: 'Home', path: '/' },
        { name: 'Features', path: '/features' },
        { name: 'Scheduler', path: '/features/scheduler' },
      ]),
    ],
  },
  {
    path: '/features/link-in-bio',
    title: 'Creator Link-in-Bio on sprintdm.site/@username | SprintDM',
    description:
      'Publish a fast edge-rendered Link-in-Bio page at sprintdm.site/@username with 12 curated themes, 13 social platforms, and real-time click analytics.',
    robots: 'index, follow',
    ogType: 'article',
    changefreq: 'monthly',
    priority: '0.85',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Features', path: '/features' },
      { name: 'Link-in-Bio', path: '/features/link-in-bio' },
    ],
    jsonLd: [
      SOFTWARE_APP_SCHEMA,
      buildBreadcrumbSchema([
        { name: 'Home', path: '/' },
        { name: 'Features', path: '/features' },
        { name: 'Link-in-Bio', path: '/features/link-in-bio' },
      ]),
    ],
  },
  {
    path: '/privacy',
    title: 'Privacy Policy | SprintDM',
    description:
      'SprintDM Privacy Policy covering Instagram Login OAuth permissions, encrypted token storage, data retention, Meta deletion callbacks, and sub-processors.',
    robots: 'index, follow',
    ogType: 'website',
    changefreq: 'monthly',
    priority: '0.4',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Privacy Policy', path: '/privacy' },
    ],
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: 'SprintDM Privacy Policy',
        url: `${SITE_URL}/privacy`,
      },
      buildBreadcrumbSchema([
        { name: 'Home', path: '/' },
        { name: 'Privacy Policy', path: '/privacy' },
      ]),
    ],
  },
  {
    path: '/terms',
    title: 'Terms of Service | SprintDM',
    description:
      'SprintDM Terms of Service covering Instagram Platform compliance, Free Starter and Creator Unlimited plans, acceptable use, and service availability.',
    robots: 'index, follow',
    ogType: 'website',
    changefreq: 'monthly',
    priority: '0.4',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Terms of Service', path: '/terms' },
    ],
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: 'SprintDM Terms of Service',
        url: `${SITE_URL}/terms`,
      },
      buildBreadcrumbSchema([
        { name: 'Home', path: '/' },
        { name: 'Terms of Service', path: '/terms' },
      ]),
    ],
  },
];

export const NOT_FOUND_META: RouteSeoMeta = {
  path: '/404',
  title: 'Page Not Found | SprintDM',
  description: 'The requested page on sprintdm.site could not be found.',
  robots: 'noindex, nofollow',
  ogType: 'website',
  changefreq: 'monthly',
  priority: '0.0',
};

export function findRouteMeta(pathname: string): RouteSeoMeta {
  const clean = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  if (clean === '/deletion-status') {
    return {
      path: '/deletion-status',
      title: 'Data Deletion Status — SprintDM',
      description: 'Confirmation status for Meta Instagram data deletion requests on SprintDM.',
      robots: 'noindex, nofollow',
      ogType: 'website',
      changefreq: 'monthly',
      priority: '0.1',
    };
  }
  return PUBLIC_ROUTES.find((r) => r.path === clean) ?? NOT_FOUND_META;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderSeoHeadTags(meta: RouteSeoMeta): string {
  const canonicalUrl =
    meta.path === '/404' ? null : `${SITE_URL}${meta.path === '/' ? '/' : meta.path}`;
  const ogUrl = canonicalUrl ?? `${SITE_URL}/`;
  const lines = [
    `<title>${escapeHtmlAttr(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta name="robots" content="${meta.robots}" />`,
    ...(canonicalUrl
      ? [`<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`]
      : []),
    `<meta property="og:type" content="${meta.ogType}" />`,
    `<meta property="og:site_name" content="SprintDM" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(ogUrl)}" />`,
    `<meta property="og:image" content="${escapeHtmlAttr(OG_IMAGE)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtmlAttr(OG_IMAGE)}" />`,
    ...(meta.jsonLd ?? []).map(
      (schema) =>
        `<script type="application/ld+json">${JSON.stringify(schema)
          .replace(/</g, '\\u003c')
          .replace(/>/g, '\\u003e')
          .replace(/&/g, '\\u0026')}</script>`,
    ),
  ];
  return lines.join('\n    ');
}
