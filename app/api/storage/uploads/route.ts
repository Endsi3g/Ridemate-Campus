import { isNull } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '../../../../src/db/index.ts';
import { users } from '../../../../src/db/schema.ts';
import { getBlockedUserIdsFor } from '../../../../src/db/repository.ts';
import { resolveAuthFromRequest } from '../../../../src/lib/auth-server.ts';
import { apiError, getRequestId } from '../../../../src/lib/api-utils.ts';
import { logger } from '../../../../src/lib/logger.ts';
import {
  buildScopedStorageKey,
  deleteStorageObject,
  getPresignedReadUrl,
  hasValidImageSignature,
  isAllowedImageMimeType,
  isStorageKeyOwnedBy,
  isValidStorageKey,
  MAX_STORAGE_UPLOAD_BYTES,
  parseImageDataUrl,
  readLocalStorageObject,
  resolveStorageDriver,
  sanitizeOwnerSegment,
  type StorageUploadCategory,
  uploadStorageObject,
} from '../../../../src/lib/neon-storage.ts';

export const dynamic = 'force-dynamic';

const JsonUploadSchema = z.object({
  category: z.enum(['avatar', 'banner', 'offer']).default('offer'),
  dataUrl: z.string().min(20).max(3_000_000),
});

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const driver = resolveStorageDriver();
    if (driver === 'unconfigured') {
      return apiError('storage_unconfigured', 503, {
        message: 'Object Storage is not configured.',
        requestId,
      });
    }

    const contentTypeHeader = (req.headers.get('content-type') || '').toLowerCase();
    let category: StorageUploadCategory = 'offer';
    let bytes: Uint8Array;
    let mimeType: string;

    if (contentTypeHeader.includes('multipart/form-data')) {
      const formData = await req.formData();
      const rawCategory = formData.get('category');
      if (
        rawCategory === 'avatar' ||
        rawCategory === 'banner' ||
        rawCategory === 'offer'
      ) {
        category = rawCategory;
      }
      const file = formData.get('file');
      if (!file || !(file instanceof Blob)) {
        return apiError('invalid_upload', 400, {
          message: 'Missing image file in formData.',
          requestId,
        });
      }
      mimeType = file.type.trim().toLowerCase();
      if (!isAllowedImageMimeType(mimeType)) {
        return apiError('unsupported_media_type', 415, {
          message: 'Only JPEG, PNG, or WebP images are supported.',
          requestId,
        });
      }
      if (file.size === 0 || file.size > MAX_STORAGE_UPLOAD_BYTES) {
        return apiError('payload_too_large', 413, {
          message: 'Image must be between 1 byte and 2 MB.',
          requestId,
        });
      }
      bytes = new Uint8Array(await file.arrayBuffer());
      if (!hasValidImageSignature(bytes, mimeType)) {
        return apiError('unsupported_media_type', 415, {
          message: 'File binary signature does not match JPEG, PNG, or WebP.',
          requestId,
        });
      }
    } else {
      const rawJson = await req.json().catch(() => null);
      const parsed = JsonUploadSchema.safeParse(rawJson);
      if (!parsed.success) {
        return apiError('invalid_upload', 400, {
          message: 'Provide a valid image dataUrl (JPEG, PNG, or WebP, max 2 MB).',
          requestId,
        });
      }
      const decoded = parseImageDataUrl(parsed.data.dataUrl);
      if (!decoded) {
        return apiError('unsupported_media_type', 400, {
          message: 'Invalid base64 image dataUrl or exceeds 2 MB.',
          requestId,
        });
      }
      category = parsed.data.category;
      bytes = decoded.bytes;
      mimeType = decoded.contentType;
    }

    const key = buildScopedStorageKey(category, authUser.uid, mimeType);
    const uploaded = await uploadStorageObject({
      key,
      body: bytes,
      contentType: mimeType,
    });
    const url = await getPresignedReadUrl(key, 900);

    return NextResponse.json(
      {
        ok: true,
        driver: uploaded.driver,
        bucket: uploaded.bucket,
        key: uploaded.key,
        contentType: uploaded.contentType,
        size: uploaded.size,
        url,
      },
      { status: 201 }
    );
  } catch (error) {
    logger.error('POST /api/storage/uploads error', { requestId, error });
    return apiError('storage_upload_failed', 500, {
      message: 'Failed to upload image to storage.',
      requestId,
    });
  }
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const driver = resolveStorageDriver();
    if (driver === 'unconfigured') {
      return apiError('storage_unconfigured', 503, {
        message: 'Object Storage is not configured.',
        requestId,
      });
    }

    const urlObj = new URL(req.url);
    const key = urlObj.searchParams.get('key')?.trim() ?? '';
    const wantsRaw =
      urlObj.searchParams.get('raw') === '1' ||
      urlObj.searchParams.get('raw') === 'true';

    if (!isValidStorageKey(key)) {
      return apiError('invalid_storage_key', 400, {
        message: 'Invalid storage object key.',
        requestId,
      });
    }

    if (authUser.role !== 'admin' && !isStorageKeyOwnedBy(key, authUser.uid)) {
      const [category, ownerSegment] = key.split('/');
      const candidates = await db
        .select({
          id: users.id,
          uid: users.uid,
          hideAvatarPublicly: users.hideAvatarPublicly,
        })
        .from(users)
        .where(isNull(users.deletedAt));
      const owner = candidates.find(
        (u) => sanitizeOwnerSegment(u.uid) === ownerSegment
      );
      if (!owner) {
        return apiError('forbidden', 403, { requestId });
      }
      const blocked = await getBlockedUserIdsFor(authUser.id);
      if (blocked.has(owner.id)) {
        return apiError('forbidden', 403, { requestId });
      }
      if (category === 'avatar' && owner.hideAvatarPublicly) {
        return apiError('forbidden', 403, { requestId });
      }
    }

    if (wantsRaw) {
      if (driver === 'local') {
        const localObj = await readLocalStorageObject(key);
        if (!localObj) {
          return apiError('not_found', 404, {
            message: 'Stored image not found.',
            requestId,
          });
        }
        return new NextResponse(new Uint8Array(localObj.bytes), {
          status: 200,
          headers: {
            'Content-Type': localObj.contentType,
            'Content-Length': String(localObj.bytes.byteLength),
            'Cache-Control': 'private, max-age=900',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }
      const signed = await getPresignedReadUrl(key, 900);
      return NextResponse.redirect(signed, 307);
    }

    const url = await getPresignedReadUrl(key, 900);
    return NextResponse.json(
      {
        ok: true,
        driver,
        key,
        url,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    logger.error('GET /api/storage/uploads error', { requestId, error });
    return apiError('storage_presign_failed', 500, {
      message: 'Failed to resolve download URL.',
      requestId,
    });
  }
}

export async function DELETE(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }

    const driver = resolveStorageDriver();
    if (driver === 'unconfigured') {
      return apiError('storage_unconfigured', 503, {
        message: 'Object Storage is not configured.',
        requestId,
      });
    }

    const key = new URL(req.url).searchParams.get('key')?.trim() ?? '';
    if (!isValidStorageKey(key)) {
      return apiError('invalid_storage_key', 400, {
        message: 'Invalid storage object key.',
        requestId,
      });
    }

    if (!isStorageKeyOwnedBy(key, authUser.uid) && authUser.role !== 'admin') {
      return apiError('forbidden', 403, {
        message: 'You can only delete your own uploaded files.',
        requestId,
      });
    }

    await deleteStorageObject(key);
    return NextResponse.json({
      ok: true,
      driver,
      deleted: true,
      key,
    });
  } catch (error) {
    logger.error('DELETE /api/storage/uploads error', { requestId, error });
    return apiError('storage_delete_failed', 500, {
      message: 'Failed to delete storage object.',
      requestId,
    });
  }
}
