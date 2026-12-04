import { NextResponse } from 'next/server';
import { withAdmin } from '@/lib/api-guard';
import { buildMediaKey, IMAGE_EXTENSIONS, presignR2Put } from '@/lib/r2';

/**
 * POST /api/uploads/presign — JSON { purpose, contentType, size, fileName?, vendorId? }
 *
 * Returns a short-lived presigned URL the browser PUTs the image to, straight
 * into Cloudflare R2, plus the public URL to save in Firestore:
 *
 *     { success, data: { uploadUrl, headers, publicUrl, key, expiresIn } }
 *
 * The folder comes from `purpose`, never from the client, so an admin page
 * can't write anywhere else in the bucket. Size and type are signed into the
 * URL, so R2 refuses a file that differs from what was approved here.
 */

const PURPOSES: Record<string, { folder: (vendorId: string) => string; maxBytes: number; needsVendor?: boolean }> = {
    hero_banner: { folder: () => 'hero_banners', maxBytes: 10 * 1024 * 1024 },
    campaign_banner: { folder: () => 'campaign_banners', maxBytes: 8 * 1024 * 1024 },
    menu_item: { folder: (v) => `menu_images/${v}`, maxBytes: 8 * 1024 * 1024, needsVendor: true },
};

function bad(error: string, status = 400) {
    return NextResponse.json({ success: false, error }, { status });
}

async function handlePOST(request: Request) {
    let body: Record<string, unknown>;
    try {
        body = await request.json();
    } catch {
        return bad('Invalid JSON');
    }

    const purpose = String(body.purpose || '');
    const spec = PURPOSES[purpose];
    if (!spec) return bad(`Unknown upload purpose "${purpose}"`);

    const contentType = String(body.contentType || '').toLowerCase();
    const ext = IMAGE_EXTENSIONS[contentType];
    if (!ext) return bad('Only JPEG, PNG, WebP, GIF or AVIF images can be uploaded');

    const size = Number(body.size);
    if (!Number.isInteger(size) || size <= 0) return bad('File size is missing');
    if (size > spec.maxBytes) return bad(`Image must be under ${Math.round(spec.maxBytes / 1024 / 1024)} MB`);

    let vendorId = '';
    if (spec.needsVendor) {
        vendorId = String(body.vendorId || '').trim();
        if (!/^[A-Za-z0-9_-]{1,128}$/.test(vendorId)) return bad('A valid vendorId is required');
    }

    try {
        const key = buildMediaKey(spec.folder(vendorId), ext, {
            stem: typeof body.fileName === 'string' ? body.fileName : '',
        });
        const signed = presignR2Put(key, contentType, size);
        return NextResponse.json({ success: true, data: signed });
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Could not prepare the upload';
        console.error('[uploads/presign]', message);
        return bad(message, 500);
    }
}

export const POST = withAdmin(handlePOST);
