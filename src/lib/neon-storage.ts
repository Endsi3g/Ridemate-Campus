import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export type StorageUploadCategory = 'avatar' | 'banner' | 'offer';

export const MAX_STORAGE_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

const ALLOWED_MIME_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

let cachedS3Client: S3Client | null = null;
let cachedEndpoint = '';
let cachedAccessKey = '';

export function getStorageBucketName(): string {
  return process.env.NEON_STORAGE_BUCKET?.trim() || 'uploads';
}

export function isNeonStorageConfigured(): boolean {
  return Boolean(
    process.env.AWS_ACCESS_KEY_ID?.trim() &&
      process.env.AWS_SECRET_ACCESS_KEY?.trim() &&
      process.env.AWS_ENDPOINT_URL_S3?.trim()
  );
}

export function isLocalStorageEnabled(): boolean {
  if (process.env.DISABLE_LOCAL_STORAGE === 'true') return false;
  if (
    typeof navigator !== 'undefined' &&
    navigator.userAgent === 'Cloudflare-Workers'
  ) {
    return false;
  }
  return typeof process !== 'undefined' && Boolean(process.versions?.node);
}

export function getLocalStorageRootDir(): string {
  const configured = process.env.STORAGE_LOCAL_DIR?.trim();
  if (configured) return path.resolve(configured);
  return path.resolve(process.cwd(), 'uploads');
}

export function resolveStorageDriver(): 's3' | 'local' | 'unconfigured' {
  if (isNeonStorageConfigured()) return 's3';
  if (isLocalStorageEnabled()) return 'local';
  return 'unconfigured';
}

function getS3Client(): S3Client {
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY?.trim();
  const endpoint = process.env.AWS_ENDPOINT_URL_S3?.trim();
  const region = process.env.AWS_REGION?.trim() || 'us-east-1';

  if (!accessKeyId || !secretAccessKey || !endpoint) {
    throw new Error('Neon Object Storage credentials are not configured.');
  }

  if (
    !cachedS3Client ||
    cachedEndpoint !== endpoint ||
    cachedAccessKey !== accessKeyId
  ) {
    cachedEndpoint = endpoint;
    cachedAccessKey = accessKeyId;
    cachedS3Client = new S3Client({
      region,
      endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  return cachedS3Client;
}

export function sanitizeOwnerSegment(uid: string): string {
  const cleaned = uid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned || 'student';
}

export function isAllowedImageMimeType(mimeType: string): boolean {
  return Object.prototype.hasOwnProperty.call(
    ALLOWED_MIME_TYPES,
    mimeType.trim().toLowerCase()
  );
}

export function buildScopedStorageKey(
  category: StorageUploadCategory,
  uid: string,
  mimeType: string
): string {
  const normalizedMime = mimeType.trim().toLowerCase();
  const ext = ALLOWED_MIME_TYPES[normalizedMime];
  if (!ext) {
    throw new Error(`Unsupported MIME type: ${mimeType}`);
  }
  const safeUid = sanitizeOwnerSegment(uid);
  const nonce = Math.random().toString(36).slice(2, 10);
  return `${category}/${safeUid}/${Date.now()}-${nonce}.${ext}`;
}

const VALID_KEY_PATTERN =
  /^(avatar|banner|offer)\/[a-zA-Z0-9_-]{1,64}\/[a-zA-Z0-9_.-]{1,120}$/;

export function isValidStorageKey(key: string): boolean {
  if (!key || key.includes('..') || key.includes('//')) return false;
  return VALID_KEY_PATTERN.test(key);
}

export function isStorageKeyOwnedBy(key: string, uid: string): boolean {
  if (!isValidStorageKey(key)) return false;
  const safeUid = sanitizeOwnerSegment(uid);
  return (
    key.startsWith(`avatar/${safeUid}/`) ||
    key.startsWith(`banner/${safeUid}/`) ||
    key.startsWith(`offer/${safeUid}/`)
  );
}

export function parseImageDataUrl(dataUrl: string): {
  bytes: Uint8Array;
  contentType: string;
} | null {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(
    dataUrl.trim()
  );
  if (!match) return null;
  const contentType = match[1].toLowerCase();
  const base64 = match[2];
  try {
    const buffer = Buffer.from(base64, 'base64');
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_STORAGE_UPLOAD_BYTES) {
      return null;
    }
    return { bytes: new Uint8Array(buffer), contentType };
  } catch {
    return null;
  }
}

function resolveLocalStoragePath(key: string): string {
  if (!isValidStorageKey(key)) {
    throw new Error('Invalid storage key');
  }
  const rootDir = getLocalStorageRootDir();
  const resolved = path.resolve(rootDir, key);
  const rootPrefix = rootDir.endsWith(path.sep) ? rootDir : `${rootDir}${path.sep}`;
  if (!resolved.startsWith(rootPrefix)) {
    throw new Error('Storage key escapes local storage root');
  }
  return resolved;
}

export async function uploadStorageObject(params: {
  key: string;
  body: Uint8Array | Buffer;
  contentType: string;
}): Promise<{
  driver: 's3' | 'local';
  bucket: string;
  key: string;
  size: number;
  contentType: string;
}> {
  if (!isValidStorageKey(params.key)) {
    throw new Error('Invalid storage key');
  }
  if (!isAllowedImageMimeType(params.contentType)) {
    throw new Error('Unsupported content type');
  }
  if (params.body.byteLength === 0 || params.body.byteLength > MAX_STORAGE_UPLOAD_BYTES) {
    throw new Error('Invalid payload size');
  }

  const driver = resolveStorageDriver();
  if (driver === 'unconfigured') {
    throw new Error('Object storage is not configured.');
  }

  if (driver === 'local') {
    const filePath = resolveLocalStoragePath(params.key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, params.body);
    return {
      driver: 'local',
      bucket: 'local',
      key: params.key,
      size: params.body.byteLength,
      contentType: params.contentType,
    };
  }

  const bucket = getStorageBucketName();
  const client = getS3Client();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: params.key,
      Body: params.body,
      ContentType: params.contentType,
    })
  );

  return {
    driver: 's3',
    bucket,
    key: params.key,
    size: params.body.byteLength,
    contentType: params.contentType,
  };
}

export async function readLocalStorageObject(
  key: string
): Promise<{ bytes: Buffer; contentType: string } | null> {
  const filePath = resolveLocalStoragePath(key);
  try {
    const bytes = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const contentType = EXT_TO_MIME[ext] ?? 'application/octet-stream';
    return { bytes, contentType };
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    if (err.code === 'ENOENT') return null;
    throw error;
  }
}

export async function getPresignedReadUrl(
  key: string,
  expiresInSeconds = 900
): Promise<string> {
  if (!isValidStorageKey(key)) {
    throw new Error('Invalid storage key');
  }
  if (resolveStorageDriver() === 'local') {
    return `/api/storage/uploads?key=${encodeURIComponent(key)}&raw=1`;
  }
  const bucket = getStorageBucketName();
  const client = getS3Client();
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
    { expiresIn: Math.max(60, Math.min(3600, expiresInSeconds)) }
  );
}

export async function deleteStorageObject(key: string): Promise<void> {
  if (!isValidStorageKey(key)) {
    throw new Error('Invalid storage key');
  }
  const driver = resolveStorageDriver();
  if (driver === 'unconfigured') {
    throw new Error('Object storage is not configured.');
  }
  if (driver === 'local') {
    const filePath = resolveLocalStoragePath(key);
    await fs.rm(filePath, { force: true });
    return;
  }
  const bucket = getStorageBucketName();
  const client = getS3Client();
  await client.send(
    new DeleteObjectCommand({
      Bucket: bucket,
      Key: key,
    })
  );
}
