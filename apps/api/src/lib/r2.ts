import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { AppConfig } from '../adapters/types.js';

let cachedClientKey = '';
let cachedClient: S3Client | null = null;
let workerR2BucketResolver: (() => R2Bucket | null) | null = null;

export function setWorkerR2BucketResolver(
  resolver: (() => R2Bucket | null) | null,
): void {
  workerR2BucketResolver = resolver;
}

function getR2Client(config: AppConfig): S3Client {
  const key = `${config.r2AccountId}:${config.r2AccessKeyId}:${config.r2SecretAccessKey}`;
  if (cachedClient && cachedClientKey === key) {
    return cachedClient;
  }
  cachedClientKey = key;
  cachedClient = new S3Client({
    region: 'auto',
    endpoint: `https://${config.r2AccountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.r2AccessKeyId,
      secretAccessKey: config.r2SecretAccessKey,
    },
  });
  return cachedClient;
}

export async function createPresignedUploadUrl(
  config: AppConfig,
  key: string,
  contentType: string,
  expiresInSeconds = 300,
  contentLength?: number,
): Promise<string> {
  const client = getR2Client(config);
  const command = new PutObjectCommand({
    Bucket: config.r2BucketName,
    Key: key,
    ContentType: contentType,
    ...(contentLength !== undefined ? { ContentLength: contentLength } : {}),
  });
  return getSignedUrl(client, command, { expiresIn: expiresInSeconds });
}

export async function deleteR2Objects(
  config: AppConfig,
  keys: string[],
): Promise<void> {
  if (keys.length === 0) return;

  // Prefer native Cloudflare R2 binding on Workers (zero S3 signing overhead)
  const nativeBucket =
    config.runtimeTarget === 'cloudflare' && workerR2BucketResolver
      ? workerR2BucketResolver()
      : null;
  if (nativeBucket) {
    await nativeBucket.delete(keys);
    return;
  }

  if (!config.r2AccountId) return;
  const client = getR2Client(config);
  const results = await Promise.allSettled(
    keys.map((Key) =>
      client.send(
        new DeleteObjectCommand({
          Bucket: config.r2BucketName,
          Key,
        }),
      ),
    ),
  );
  const rejected = results.find((r) => r.status === 'rejected');
  if (rejected && rejected.status === 'rejected') {
    throw rejected.reason;
  }
}
