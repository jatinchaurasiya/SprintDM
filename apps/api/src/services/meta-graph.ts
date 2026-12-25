import { META_GRAPH_VERSION } from '@sprintdm/shared';
import type { DmButton } from '@sprintdm/shared';
import type { AppConfig } from '../adapters/types.js';

export function resolveGraphBaseUrl(
  config: Pick<AppConfig, 'metaLoginConfigId'>,
  tokenMode?: 'instagram' | 'unified',
): string {
  if (tokenMode === 'unified') return 'https://graph.facebook.com';
  if (tokenMode === 'instagram') return 'https://graph.instagram.com';
  return config.metaLoginConfigId
    ? 'https://graph.facebook.com'
    : 'https://graph.instagram.com';
}

export class MetaApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: number | undefined,
    message: string,
    public readonly subcode?: number,
  ) {
    super(message);
    this.name = 'MetaApiError';
  }

  get isRateLimited(): boolean {
    return (
      this.status === 429 ||
      this.code === 4 ||
      this.code === 32 ||
      this.code === 613
    );
  }

  get isTokenInvalid(): boolean {
    return this.code === 190;
  }

  get isDmAccessDisabled(): boolean {
    return this.message.includes('disabled access to Instagram Direct Messaging');
  }

  get isMediaNotReady(): boolean {
    return (
      this.code === 9007 ||
      this.subcode === 2207027 ||
      /media id is not available|not ready for publishing/i.test(this.message)
    );
  }

  get isContainerExpired(): boolean {
    return (
      this.subcode === 2207008 ||
      /container.*expired|expired.*container/i.test(this.message)
    );
  }
}

async function metaFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    signal: init?.signal ?? AbortSignal.timeout(20_000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string; code?: number; error_subcode?: number };
  } & T;

  if (!res.ok) {
    throw new MetaApiError(
      res.status,
      data.error?.code,
      data.error?.message ?? `Meta Graph API error (${res.status})`,
      data.error?.error_subcode,
    );
  }
  return data;
}

export type MetaTemplateButton =
  | { type: 'web_url'; url: string; title: string }
  | { type: 'postback'; title: string; payload: string };

export type MetaMessagePayload =
  | { text: string }
  | {
      attachment: {
        type: 'template';
        payload:
          | {
              template_type: 'generic';
              elements: Array<{
                title: string;
                buttons: MetaTemplateButton[];
              }>;
            }
          | {
              template_type: 'button';
              text: string;
              buttons: MetaTemplateButton[];
            };
      };
    };

export function buildDmMessagePayload(
  dmText: string,
  buttons: DmButton[],
): MetaMessagePayload {
  if (buttons.length === 0) {
    return { text: dmText };
  }
  if (dmText.length <= 80) {
    return {
      attachment: {
        type: 'template',
        payload: {
          template_type: 'generic',
          elements: [
            {
              title: dmText,
              buttons: buttons.slice(0, 3).map((b) => ({
                type: 'web_url',
                url: b.url,
                title: b.title.slice(0, 20),
              })),
            },
          ],
        },
      },
    };
  }
  const formattedLinks = buttons
    .slice(0, 3)
    .map((b) => `👉 ${b.title}: ${b.url}`)
    .join('\n');
  return { text: `${dmText}\n\n${formattedLinks}` };
}

export async function sendPublicCommentReply(
  commentId: string,
  message: string,
  accessToken: string,
  version = META_GRAPH_VERSION,
  graphBaseUrl = 'https://graph.instagram.com',
): Promise<{ id: string }> {
  const url = `${graphBaseUrl}/${version}/${encodeURIComponent(commentId)}/replies`;
  return metaFetch<{ id: string }>(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ message }),
  });
}

export async function sendPrivateReplyToComment(
  igUserId: string,
  commentId: string,
  message: MetaMessagePayload,
  accessToken: string,
  version = META_GRAPH_VERSION,
  graphBaseUrl = 'https://graph.instagram.com',
): Promise<{ message_id?: string; recipient_id?: string }> {
  const url = `${graphBaseUrl}/${version}/${encodeURIComponent(igUserId)}/messages`;
  return metaFetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      recipient: { comment_id: commentId },
      message,
    }),
  });
}

export async function sendDirectMessage(
  igUserId: string,
  recipientIgsid: string,
  message: MetaMessagePayload,
  accessToken: string,
  version = META_GRAPH_VERSION,
  graphBaseUrl = 'https://graph.instagram.com',
): Promise<{ message_id?: string; recipient_id?: string }> {
  const url = `${graphBaseUrl}/${version}/${encodeURIComponent(igUserId)}/messages`;
  return metaFetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      recipient: { id: recipientIgsid },
      message,
    }),
  });
}

function bearerHeaders(accessToken: string): Record<string, string> {
  return { Authorization: `Bearer ${accessToken}` };
}

export async function checkUserFollowsCreator(
  igsid: string,
  accessToken: string,
  version = META_GRAPH_VERSION,
  graphBaseUrl = 'https://graph.instagram.com',
): Promise<{ isFollowing: boolean; username?: string }> {
  const url =
    `${graphBaseUrl}/${version}/${encodeURIComponent(igsid)}` +
    `?fields=is_user_follow_business,username`;
  const res = await metaFetch<{
    is_user_follow_business?: boolean;
    username?: string;
  }>(url, { headers: bearerHeaders(accessToken) });
  return {
    isFollowing: Boolean(res.is_user_follow_business),
    username: res.username,
  };
}

export interface IgMediaItem {
  id: string;
  caption?: string;
  media_type: 'IMAGE' | 'VIDEO' | 'CAROUSEL_ALBUM';
  media_url?: string;
  thumbnail_url?: string;
  permalink?: string;
  timestamp?: string;
}

export async function fetchCreatorMedia(
  igUserId: string,
  accessToken: string,
  limit = 25,
  version = META_GRAPH_VERSION,
  graphBaseUrl = 'https://graph.instagram.com',
): Promise<IgMediaItem[]> {
  const url =
    `${graphBaseUrl}/${version}/${encodeURIComponent(igUserId)}/media` +
    `?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp` +
    `&limit=${limit}`;
  const res = await metaFetch<{ data?: IgMediaItem[] }>(url, {
    headers: bearerHeaders(accessToken),
  });
  return res.data ?? [];
}

export async function fetchMediaDetails(
  mediaId: string,
  accessToken: string,
  version = META_GRAPH_VERSION,
  graphBaseUrl = 'https://graph.instagram.com',
): Promise<IgMediaItem | null> {
  const url =
    `${graphBaseUrl}/${version}/${encodeURIComponent(mediaId)}` +
    `?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp`;
  return metaFetch<IgMediaItem>(url, { headers: bearerHeaders(accessToken) });
}

export async function createMediaContainer(
  igUserId: string,
  params: Record<string, unknown>,
  accessToken: string,
  version = META_GRAPH_VERSION,
  graphBaseUrl = 'https://graph.instagram.com',
): Promise<{ id: string }> {
  const url = `${graphBaseUrl}/${version}/${encodeURIComponent(igUserId)}/media`;
  return metaFetch<{ id: string }>(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  });
}

export async function getContainerStatus(
  creationId: string,
  accessToken: string,
  version = META_GRAPH_VERSION,
  graphBaseUrl = 'https://graph.instagram.com',
): Promise<{ status_code?: string; status?: string }> {
  const url =
    `${graphBaseUrl}/${version}/${encodeURIComponent(creationId)}` +
    `?fields=status_code,status`;
  return metaFetch(url, { headers: bearerHeaders(accessToken) });
}

export async function publishMediaContainer(
  igUserId: string,
  creationId: string,
  accessToken: string,
  version = META_GRAPH_VERSION,
  graphBaseUrl = 'https://graph.instagram.com',
): Promise<{ id: string }> {
  const url = `${graphBaseUrl}/${version}/${encodeURIComponent(igUserId)}/media_publish`;
  return metaFetch<{ id: string }>(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ creation_id: creationId }),
  });
}

export interface IgCommentItem {
  id: string;
  text?: string;
  timestamp?: string;
  username?: string;
  from?: { id?: string; username?: string };
}

export async function fetchMediaComments(
  mediaId: string,
  accessToken: string,
  limit = 25,
  version = META_GRAPH_VERSION,
  graphBaseUrl = 'https://graph.instagram.com',
): Promise<IgCommentItem[]> {
  const baseUrl =
    `${graphBaseUrl}/${version}/${encodeURIComponent(mediaId)}/comments` +
    `?limit=${limit}`;

  try {
    const res = await metaFetch<{ data?: IgCommentItem[] }>(
      `${baseUrl}&fields=${encodeURIComponent('id,text,timestamp,from{id,username}')}`,
      { headers: bearerHeaders(accessToken) },
    );
    return res.data ?? [];
  } catch (err) {
    if (err instanceof MetaApiError && err.status === 400 && !err.isTokenInvalid) {
      const res = await metaFetch<{ data?: IgCommentItem[] }>(
        `${baseUrl}&fields=${encodeURIComponent('id,text,timestamp')}`,
        { headers: bearerHeaders(accessToken) },
      );
      return res.data ?? [];
    }
    throw err;
  }
}

export async function fetchInstagramProfile(
  accessToken: string,
  version = META_GRAPH_VERSION,
  graphBaseUrl = 'https://graph.instagram.com',
): Promise<{
  id?: string;
  user_id?: string;
  username?: string;
  account_type?: string;
  profile_picture_url?: string;
}> {
  const url =
    `${graphBaseUrl}/${version}/me` +
    `?fields=id,user_id,username,account_type,profile_picture_url`;
  const raw = await metaFetch<{
    id?: string;
    user_id?: string;
    username?: string;
    account_type?: string;
    profile_picture_url?: string;
    data?: Array<{
      id?: string;
      user_id?: string;
      username?: string;
      account_type?: string;
      profile_picture_url?: string;
    }>;
  }>(url, { headers: bearerHeaders(accessToken) });
  return raw.data?.[0] ?? raw;
}

export async function subscribeAccountWebhooks(
  igUserId: string,
  accessToken: string,
  version = META_GRAPH_VERSION,
  graphBaseUrl = 'https://graph.instagram.com',
): Promise<{ subscribedFields: string[] }> {
  const desiredFields = ['comments', 'messages', 'messaging_postbacks'];
  const fallbackFields = ['comments', 'messages'];

  const postFields = async (fields: string[]) => {
    const url =
      `${graphBaseUrl}/${version}/${encodeURIComponent(igUserId)}/subscribed_apps` +
      `?subscribed_fields=${encodeURIComponent(fields.join(','))}`;
    return metaFetch<{ success?: boolean }>(url, {
      method: 'POST',
      headers: bearerHeaders(accessToken),
    });
  };

  try {
    await postFields(desiredFields);
    return { subscribedFields: desiredFields };
  } catch (err) {
    if (err instanceof MetaApiError && err.status === 400 && !err.isTokenInvalid) {
      await postFields(fallbackFields);
      return { subscribedFields: fallbackFields };
    }
    throw err;
  }
}

export async function fetchAccountWebhookSubscriptions(
  igUserId: string,
  accessToken: string,
  version = META_GRAPH_VERSION,
  graphBaseUrl = 'https://graph.instagram.com',
): Promise<Array<{ id?: string; subscribed_fields?: string[] }>> {
  const url =
    `${graphBaseUrl}/${version}/${encodeURIComponent(igUserId)}/subscribed_apps`;
  const res = await metaFetch<{
    data?: Array<{ id?: string; subscribed_fields?: string[] }>;
  }>(url, { headers: bearerHeaders(accessToken) });
  return res.data ?? [];
}

export async function unsubscribeApp(
  igUserId: string,
  accessToken: string,
  version = META_GRAPH_VERSION,
  graphBaseUrl = 'https://graph.instagram.com',
): Promise<void> {
  const url =
    `${graphBaseUrl}/${version}/${encodeURIComponent(igUserId)}/subscribed_apps`;
  await fetch(url, {
    method: 'DELETE',
    headers: bearerHeaders(accessToken),
    signal: AbortSignal.timeout(10_000),
  });
}
