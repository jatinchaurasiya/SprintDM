import { z } from 'zod';
import {
  AUTOMATION_TEMPLATE_IDS,
  BIO_RESERVED_SLUGS,
  BIO_SLUG_REGEX,
  BIO_SOCIAL_PLATFORM_IDS,
  normalizeBioSocialUrl,
} from './constants.js';

export const triggerTypeSchema = z.enum(['comment', 'story_reply', 'dm_keyword']);
export const automationTemplateIdSchema = z.enum(AUTOMATION_TEMPLATE_IDS);
export const targetScopeSchema = z.enum([
  'specific_media',
  'next_media',
  'all_media',
]);
export const matchTypeSchema = z.enum(['exact', 'contains', 'any']);
export const mediaTypeSchema = z.enum(['IMAGE', 'REELS', 'CAROUSEL']);

const httpUrlSchema = z
  .string()
  .trim()
  .url()
  .max(500)
  .refine(
    (raw) => {
      try {
        const parsed = new URL(raw);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'URL must start with http:// or https://' },
  );

export const dmButtonSchema = z.object({
  title: z.string().trim().min(1).max(20),
  url: httpUrlSchema,
});

export const createRuleSchema = z
  .object({
    igAccountId: z.string().min(1),
    name: z.string().trim().min(1).max(80),
    templateId: automationTemplateIdSchema.nullable().optional(),
    triggerType: triggerTypeSchema,
    targetScope: targetScopeSchema.optional(),
    includeStories: z.boolean().optional(),
    mediaId: z.string().trim().min(1).nullable().default(null),
    scheduledPostId: z.string().trim().min(1).nullable().default(null),
    mediaThumbnailUrl: z.string().trim().url().nullable().optional(),
    mediaCaptionPreview: z.string().trim().max(200).nullable().optional(),
    matchType: matchTypeSchema.default('contains'),
    keywords: z.array(z.string().trim().min(1).max(60)).max(25).default([]),
    publicReplies: z.array(z.string().trim().min(1).max(200)).max(10).default([]),
    dmText: z.string().trim().min(1).max(950),
    dmButtons: z.array(dmButtonSchema).max(3).default([]),
    captureEmail: z.boolean().default(false),
    emailPrompt: z.string().trim().max(400).nullable().optional(),
    requireFollowGate: z.boolean().default(false),
    followGatePrompt: z.string().trim().max(400).nullable().optional(),
    notFollowingMessage: z.string().trim().max(400).nullable().optional(),
    reminderEnabled: z.boolean().default(false),
    reminderDelayMinutes: z.number().int().min(1).max(1320).default(30),
    reminderText: z.string().trim().max(500).nullable().optional(),
    isEnabled: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.captureEmail && !data.emailPrompt?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['emailPrompt'],
        message: 'Enter the message asking for their email address.',
      });
    }
    if (data.reminderEnabled && data.dmButtons.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dmButtons'],
        message: 'Add a destination button URL to track clicks for the reminder.',
      });
    }
    if (data.triggerType !== 'comment') return;
    const effectiveScope =
      data.targetScope ?? (data.mediaId ? 'specific_media' : 'all_media');
    if (
      effectiveScope === 'specific_media' &&
      !data.mediaId?.trim() &&
      !data.scheduledPostId?.trim()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['mediaId'],
        message: 'Pick a published post, a scheduled Reel, or enter a Media ID.',
      });
    }
  });

export const updateRuleSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  templateId: automationTemplateIdSchema.nullable().optional(),
  triggerType: triggerTypeSchema.optional(),
  targetScope: targetScopeSchema.optional(),
  includeStories: z.boolean().optional(),
  mediaId: z.string().trim().min(1).nullable().optional(),
  scheduledPostId: z.string().trim().min(1).nullable().optional(),
  mediaThumbnailUrl: z.string().trim().url().nullable().optional(),
  mediaCaptionPreview: z.string().trim().max(200).nullable().optional(),
  matchType: matchTypeSchema.optional(),
  keywords: z.array(z.string().trim().min(1).max(60)).max(25).optional(),
  publicReplies: z.array(z.string().trim().min(1).max(200)).max(10).optional(),
  dmText: z.string().trim().min(1).max(950).optional(),
  dmButtons: z.array(dmButtonSchema).max(3).optional(),
  captureEmail: z.boolean().optional(),
  emailPrompt: z.string().trim().max(400).nullable().optional(),
  requireFollowGate: z.boolean().optional(),
  followGatePrompt: z.string().trim().max(400).nullable().optional(),
  notFollowingMessage: z.string().trim().max(400).nullable().optional(),
  reminderEnabled: z.boolean().optional(),
  reminderDelayMinutes: z.number().int().min(1).max(1320).optional(),
  reminderText: z.string().trim().max(500).nullable().optional(),
  isEnabled: z.boolean().optional(),
});

export const requestUploadUrlSchema = z
  .object({
    igAccountId: z.string().min(1),
    mediaType: mediaTypeSchema,
    contentType: z.string().regex(/^(image\/(jpeg|png|webp)|video\/(mp4|quicktime))$/),
    fileSizeBytes: z.number().int().positive().max(100 * 1024 * 1024),
  })
  .superRefine((data, ctx) => {
    if (
      data.contentType.startsWith('image/') &&
      data.fileSizeBytes > 8 * 1024 * 1024
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['fileSizeBytes'],
        message: 'Instagram rejects image uploads larger than 8 MB.',
      });
    }
    if (data.mediaType === 'IMAGE' && !data.contentType.startsWith('image/')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['contentType'],
        message: 'Feed image posts require a JPG, PNG, or WebP file.',
      });
    }
    if (data.mediaType === 'REELS' && !data.contentType.startsWith('video/')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['contentType'],
        message: 'Instagram Reels require an MP4 or MOV video file.',
      });
    }
  });

export const createScheduledPostSchema = z
  .object({
    igAccountId: z.string().min(1),
    mediaType: mediaTypeSchema,
    r2Keys: z.array(z.string().min(1)).min(1).max(10),
    caption: z.string().max(2200).default(''),
    scheduledAt: z.number().int().positive(),
    autoAttachRuleId: z.string().min(1).nullable().optional(),
    confirmRetargetRule: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (new Set(data.r2Keys).size !== data.r2Keys.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['r2Keys'],
        message: 'Duplicate media slides are not allowed.',
      });
    }
  });

export const updateScheduledPostSchema = z
  .object({
    mediaType: mediaTypeSchema.optional(),
    r2Keys: z.array(z.string().min(1)).min(1).max(10).optional(),
    caption: z.string().max(2200).optional(),
    scheduledAt: z.number().int().positive().optional(),
    autoAttachRuleId: z.string().min(1).nullable().optional(),
    confirmRetargetRule: z.boolean().optional(),
    status: z.enum(['draft', 'scheduled']).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.r2Keys && new Set(data.r2Keys).size !== data.r2Keys.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['r2Keys'],
        message: 'Duplicate media slides are not allowed.',
      });
    }
  });

export const bioSocialPlatformSchema = z.enum(BIO_SOCIAL_PLATFORM_IDS);

export const bioSocialItemSchema = z
  .object({
    id: z.string().optional(),
    platform: bioSocialPlatformSchema,
    url: z.string().trim().min(1).max(500),
    isActive: z.boolean().default(true),
  })
  .superRefine((item, ctx) => {
    if (!normalizeBioSocialUrl(item.platform, item.url)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['url'],
        message:
          item.platform === 'email'
            ? 'Enter a valid email address'
            : item.platform === 'whatsapp'
              ? 'Enter a phone number, username, or https://wa.me/ URL'
              : 'Enter a valid handle or https:// URL',
      });
    }
  });

export const bioLinkItemSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(1).max(80),
  url: httpUrlSchema,
  isActive: z.boolean().default(true),
});

export const bioThemeSchema = z.object({
  preset: z
    .enum([
      'ink',
      'paper',
      'editorial',
      'dusk',
      'forest',
      'mono',
      'portrait',
      'signature',
      'vinyl',
      'window',
      'lilac',
      'zine',
    ])
    .default('ink'),
  bgColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#0A0A0C'),
  cardColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#17171B'),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#612DF5'),
  textColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#F4F4F6'),
});

export const updateBioSchema = z.object({
  igAccountId: z.string().min(1),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      BIO_SLUG_REGEX,
      'Username must be 2-40 characters using lowercase letters, numbers, dots or underscores',
    )
    .refine(
      (s) => !BIO_RESERVED_SLUGS.has(s),
      'This username is reserved by SprintDM',
    ),
  displayName: z.string().trim().min(1).max(60),
  bioText: z.string().trim().max(240).default(''),
  theme: bioThemeSchema.default({}),
  links: z.array(bioLinkItemSchema).max(20),
  socials: z.array(bioSocialItemSchema).max(8).default([]),
});

export type RuleTargetScope = z.infer<typeof targetScopeSchema>;
export type CreateRuleInput = z.infer<typeof createRuleSchema>;
export type UpdateRuleInput = z.infer<typeof updateRuleSchema>;
export type CreateScheduledPostInput = z.infer<typeof createScheduledPostSchema>;
export type UpdateScheduledPostInput = z.infer<typeof updateScheduledPostSchema>;
export type UpdateBioInput = z.infer<typeof updateBioSchema>;
export type DmButton = z.infer<typeof dmButtonSchema>;
export type BioTheme = z.infer<typeof bioThemeSchema>;
export type BioSocialItem = z.infer<typeof bioSocialItemSchema>;

export const registerEmailSchema = z.object({
  name: z.string().trim().min(1).max(60),
  email: z.string().trim().toLowerCase().email().max(160),
  password: z.string().min(8).max(128),
});

export const loginEmailSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(160),
  password: z.string().min(1).max(128),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(60),
  email: z.string().trim().toLowerCase().email().max(160).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128).optional(),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

export const deleteAccountSchema = z.object({
  confirm: z.literal('DELETE', {
    errorMap: () => ({ message: 'Type DELETE to confirm account deletion' }),
  }),
});

export type RegisterEmailInput = z.infer<typeof registerEmailSchema>;
export type LoginEmailInput = z.infer<typeof loginEmailSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
