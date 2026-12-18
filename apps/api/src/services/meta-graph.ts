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
}

async function metaFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    signal: init?.signal ?? AbortSignal.timeout(20_000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string; code?: number };
  } & T;

  if (!res.ok) {
    throw new MetaApiError(
      res.status,
      data.error?.code,
      data.error?.message ?? `Meta Graph API error (${res.status})`,
    );
  }
  return data;
}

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
                buttons: Array<{ type: 'web_url'; url: string; title: string }>;
              }>;
            }
          | {
              template_type: 'button';
              text: string;
              buttons: Array<{
                type: 'postback';
                title: string;
                payload: string;
              }>;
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

export async function checkUserFollowsCreator(
  igsid: string,
  accessToken: string,
  version = META_GRAPH_VERSION,
  graphBaseUrl = 'https://graph.instagram.com',
): Promise<{ isFollowing: boolean; username?: string }> {
  const url =
    `${graphBaseUrl}/${version}/${encodeURIComponent(igsid)}` +
    `?fields=is_user_follow_business,username&access_token=${encodeURIComponent(accessToken)}`;
  const res = await metaFetch<{
    is_user_follow_business?: boolean;
    username?: string;
  }>(url);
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
    `&limit=${limit}&access_token=${encodeURIComponent(accessToken)}`;
  const res = await metaFetch<{ data?: IgMediaItem[] }>(url);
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
    `?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp` +
    `&access_token=${encodeURIComponent(accessToken)}`;
  return metaFetch<IgMediaItem>(url);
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
    `?fields=status_code,status&access_token=${encodeURIComponent(accessToken)}`;
  return metaFetch(url);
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

export async function unsubscribeApp(
  igUserId: string,
  accessToken: string,
  version = META_GRAPH_VERSION,
  graphBaseUrl = 'https://graph.instagram.com',
): Promise<void> {
  const url =
    `${graphBaseUrl}/${version}/${encodeURIComponent(igUserId)}/subscribed_apps` +
    `?access_token=${encodeURIComponent(accessToken)}`;
  await fetch(url, {
    method: 'DELETE',
    signal: AbortSignal.timeout(10_000),
  });
}
