/**
 * Browser-side image upload to Cloudflare R2.
 *
 *     const url = await uploadImageToR2(file, 'menu_item', { vendorId });
 *
 * 1. Asks /api/uploads/presign (admin-only) for a short-lived signed URL.
 * 2. PUTs the file straight to R2 — it never passes through Vercel.
 * 3. Returns the public https://media.delitocdn.live/... URL to save.
 *
 * Needs a CORS rule on the R2 bucket allowing PUT from the admin panel's
 * origin (see R2_UPLOADS.md).
 */

import { authenticatedFetch } from '@/lib/api-client';

export type UploadPurpose = 'hero_banner' | 'campaign_banner' | 'menu_item';

export async function uploadImageToR2(
    file: File,
    purpose: UploadPurpose,
    opts: { vendorId?: string } = {}
): Promise<string> {
    if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.');

    const presignRes = await authenticatedFetch('/api/uploads/presign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            purpose,
            contentType: file.type,
            size: file.size,
            fileName: file.name,
            vendorId: opts.vendorId,
        }),
    });
    const presign = await presignRes.json().catch(() => null);
    if (!presignRes.ok || !presign?.success) {
        throw new Error(presign?.error || `Could not start the upload (${presignRes.status})`);
    }

    const { uploadUrl, headers, publicUrl } = presign.data as {
        uploadUrl: string;
        headers: Record<string, string>;
        publicUrl: string;
    };

    let putRes: Response;
    try {
        putRes = await fetch(uploadUrl, { method: 'PUT', headers, body: file });
    } catch {
        // A CORS refusal surfaces as a network error with no status.
        throw new Error('Upload to storage was blocked. Check your connection, or the R2 bucket CORS rule.');
    }
    if (!putRes.ok) {
        throw new Error(`Upload to storage failed (${putRes.status}). Please try again.`);
    }
    return publicUrl;
}
