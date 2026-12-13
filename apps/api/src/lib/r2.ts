import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { AppConfig } from '../adapters/types.js';

function createR2Client(config: AppConfig): S3Client {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${config.r2AccountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.r2AccessKeyId,
      secretAccessKey: config.r2SecretAccessKey,
    },
  });
}

export async function createPresignedUploadUrl(
  config: AppConfig,
  key: string,
  contentType: string,
  expiresInSeconds = 300,
  contentLength?: number,
): Promise<string> {
  const client = createR2Client(config);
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
  if (!config.r2AccountId || keys.length === 0) return;
  const client = createR2Client(config);
  await Promise.allSettled(
    keys.map((Key) =>
      client.send(
        new DeleteObjectCommand({
          Bucket: config.r2BucketName,
          Key,
        }),
      ),
    ),
  );
}
