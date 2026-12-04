/**
 * Cloudflare R2 uploads for the admin panel (server only).
 *
 * Every image the admin panel uploads lands in the R2 bucket `platoos-media`
 * and is served by the `platoos-media` Worker at MEDIA_BASE_URL
 * (https://media.delitocdn.live). See r2-migration/README.md.
 *
 * ── Key layout ──
 *
 * The Worker only serves Cloudinary-shaped paths (`image|video|raw/upload/...`),
 * so new keys use the same shape:
 *
 *     image/upload/v<unix-seconds>/<folder>/<random>.<ext>
 *     raw/upload/v<unix-seconds>/<folder>/<random>.<ext>     (Lottie files)
 *
 * The public URL is then `${MEDIA_BASE_URL}/${key}`. Keys are never reused, so
 * the Worker's 7-day cache can't serve a stale image.
 *
 * ── Signing ──
 *
 * R2 speaks the S3 API. Requests are signed with AWS Signature V4 using
 * node:crypto, so no AWS SDK is needed. Two uses:
 *
 *   presignR2Put()  — a short-lived URL the BROWSER PUTs the file to directly.
 *                     The file never passes through Vercel, so its 4.5 MB
 *                     request limit doesn't apply. Content-Type and
 *                     Content-Length are signed, so the browser must send
 *                     exactly the type and size the server approved.
 *   putR2Object()   — the server uploads bytes it already holds.
 *
 * Env (Vercel → Settings → Environment Variables; never NEXT_PUBLIC_):
 *   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
 *   R2_BUCKET (default platoos-media), MEDIA_BASE_URL (default https://media.delitocdn.live)
 */

import { createHash, createHmac, randomBytes } from 'node:crypto';

export interface R2Config {
    accountId: string;
    accessKeyId: string;
    secretAccessKey: string;
    bucket: string;
    publicBaseUrl: string;
}

export function getR2Config(): R2Config {
    const accountId = process.env.R2_ACCOUNT_ID?.trim();
    const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
    if (!accountId || !accessKeyId || !secretAccessKey) {
        throw new Error(
            'R2 is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY.'
        );
    }
    return {
        accountId,
        accessKeyId,
        secretAccessKey,
        bucket: process.env.R2_BUCKET?.trim() || 'platoos-media',
        publicBaseUrl: (process.env.MEDIA_BASE_URL?.trim() || 'https://media.delitocdn.live').replace(/\/+$/, ''),
    };
}

/* ── Keys ──────────────────────────────────────────────────────────────── */

export const IMAGE_EXTENSIONS: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/avif': 'avif',
};

/** Lowercase, url-safe folder path: letters, digits, `_`, `-`, and `/` between parts. */
export function safeFolder(folder: string): string {
    const parts = folder
        .split('/')
        .map((p) => p.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64))
        .filter(Boolean);
    if (parts.length === 0) throw new Error('Invalid upload folder');
    return parts.join('/');
}

/**
 * A fresh, unique key. `stem` (optional) keeps a readable hint of the original
 * file name; a random suffix makes the key unguessable and collision-free.
 */
export function buildMediaKey(
    folder: string,
    ext: string,
    opts: { resource?: 'image' | 'raw'; stem?: string } = {}
): string {
    const resource = opts.resource ?? 'image';
    const version = Math.floor(Date.now() / 1000);
    const stem = (opts.stem || '')
        .replace(/\.[^.]+$/, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40);
    const rand = randomBytes(8).toString('hex');
    const name = stem ? `${stem}_${rand}` : rand;
    const cleanExt = ext.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
    return `${resource}/upload/v${version}/${safeFolder(folder)}/${name}.${cleanExt}`;
}

export function publicUrlForKey(key: string, cfg: R2Config = getR2Config()): string {
    return `${cfg.publicBaseUrl}/${encodeKey(key)}`;
}

/* ── SigV4 ─────────────────────────────────────────────────────────────── */

const REGION = 'auto';
const SERVICE = 's3';

function rfc3986(s: string): string {
    return encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

function encodeKey(key: string): string {
    return key.split('/').map(rfc3986).join('/');
}

function sha256Hex(data: string | Buffer): string {
    return createHash('sha256').update(data).digest('hex');
}

function hmac(key: Buffer | string, data: string): Buffer {
    return createHmac('sha256', key).update(data).digest();
}

function amzDates(now: Date) {
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, ''); // 20261205T014500Z
    return { amzDate, dateStamp: amzDate.slice(0, 8) };
}

function signingKey(secret: string, dateStamp: string): Buffer {
    const kDate = hmac('AWS4' + secret, dateStamp);
    const kRegion = hmac(kDate, REGION);
    const kService = hmac(kRegion, SERVICE);
    return hmac(kService, 'aws4_request');
}

export interface PresignedPut {
    key: string;
    uploadUrl: string;
    publicUrl: string;
    /** Headers the browser must send with the PUT, exactly as given. */
    headers: Record<string, string>;
    expiresIn: number;
}

/**
 * Presigned PUT URL for one object. Signs host, content-length and
 * content-type, so R2 rejects any upload whose size or type differs.
 */
export function presignR2Put(
    key: string,
    contentType: string,
    contentLength: number,
    opts: { expiresIn?: number; now?: Date; config?: R2Config } = {}
): PresignedPut {
    const cfg = opts.config ?? getR2Config();
    const expiresIn = opts.expiresIn ?? 600;
    const { amzDate, dateStamp } = amzDates(opts.now ?? new Date());
    const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
    const canonicalUri = `/${rfc3986(cfg.bucket)}/${encodeKey(key)}`;
    const scope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;
    const signedHeaders = 'content-length;content-type;host';

    const query: Record<string, string> = {
        'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
        'x-amz-content-sha256': 'UNSIGNED-PAYLOAD',
        'X-Amz-Credential': `${cfg.accessKeyId}/${scope}`,
        'X-Amz-Date': amzDate,
        'X-Amz-Expires': String(expiresIn),
        'X-Amz-SignedHeaders': signedHeaders,
    };
    const canonicalQuery = Object.keys(query)
        .sort()
        .map((k) => `${rfc3986(k)}=${rfc3986(query[k])}`)
        .join('&');

    const canonicalHeaders =
        `content-length:${contentLength}\n` +
        `content-type:${contentType.trim()}\n` +
        `host:${host}\n`;

    const canonicalRequest = [
        'PUT',
        canonicalUri,
        canonicalQuery,
        canonicalHeaders,
        signedHeaders,
        'UNSIGNED-PAYLOAD',
    ].join('\n');

    const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
    const signature = createHmac('sha256', signingKey(cfg.secretAccessKey, dateStamp))
        .update(stringToSign)
        .digest('hex');

    return {
        key,
        uploadUrl: `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`,
        publicUrl: publicUrlForKey(key, cfg),
        headers: { 'Content-Type': contentType.trim() },
        expiresIn,
    };
}

/** Server-side upload of bytes already in memory. Returns the public URL. */
export async function putR2Object(key: string, body: Buffer, contentType: string): Promise<string> {
    const cfg = getR2Config();
    const signed = presignR2Put(key, contentType, body.length, { expiresIn: 300, config: cfg });
    const res = await fetch(signed.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': contentType.trim(), 'Content-Length': String(body.length) },
        body: new Uint8Array(body),
    });
    if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`R2 upload failed (${res.status}) ${text.slice(0, 200)}`);
    }
    return signed.publicUrl;
}
