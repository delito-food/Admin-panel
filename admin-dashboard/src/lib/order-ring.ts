/**
 * The new-order ring, synthesised once in the browser as a small WAV.
 *
 * No audio asset to ship or cache-bust: a two-tone bell (E6 → C6, played
 * twice) followed by about a second of silence, so `audio.loop = true` gives a
 * steady "ding-dong ding-dong … ding-dong ding-dong" until someone stops it.
 *
 * An <audio> element is used instead of Web Audio scheduling on purpose: a
 * looping element keeps playing in a background tab without any timers, which
 * Chrome throttles hard once a tab has been hidden for a few minutes.
 */

let cachedUrl: string | null = null;

const SAMPLE_RATE = 22_050;
const LOOP_SECONDS = 3.0;
const NOTE_TAIL_SECONDS = 0.9;
const NOTES: { freq: number; at: number }[] = [
    { freq: 1318.51, at: 0.0 },  // E6
    { freq: 1046.5, at: 0.32 },  // C6
    { freq: 1318.51, at: 0.64 },
    { freq: 1046.5, at: 0.96 },
];

function writeString(view: DataView, offset: number, s: string) {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
}

function buildRingWav(): Blob {
    const total = Math.floor(SAMPLE_RATE * LOOP_SECONDS);
    const samples = new Float32Array(total);
    const tail = Math.floor(SAMPLE_RATE * NOTE_TAIL_SECONDS);

    for (const { freq, at } of NOTES) {
        const start = Math.floor(at * SAMPLE_RATE);
        for (let i = 0; i < tail && start + i < total; i++) {
            const t = i / SAMPLE_RATE;
            const attack = t < 0.004 ? t / 0.004 : 1;
            const env = attack * Math.exp(-t * 5.5);
            const w = 2 * Math.PI * freq * t;
            // Fundamental + a couple of overtones reads as a bell, not a beep
            samples[start + i] += env * (Math.sin(w) + 0.45 * Math.sin(2 * w) + 0.18 * Math.sin(3 * w));
        }
    }

    let peak = 0;
    for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(samples[i]));
    const gain = peak > 0 ? 0.92 / peak : 1;

    const buffer = new ArrayBuffer(44 + total * 2);
    const view = new DataView(buffer);
    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + total * 2, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);           // PCM chunk size
    view.setUint16(20, 1, true);            // PCM
    view.setUint16(22, 1, true);            // mono
    view.setUint32(24, SAMPLE_RATE, true);
    view.setUint32(28, SAMPLE_RATE * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(view, 36, 'data');
    view.setUint32(40, total * 2, true);

    for (let i = 0; i < total; i++) {
        const v = Math.max(-1, Math.min(1, samples[i] * gain));
        view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
    }
    return new Blob([buffer], { type: 'audio/wav' });
}

/** Object URL of the ring (built on first use, then shared). Browser only. */
export function getOrderRingUrl(): string {
    if (!cachedUrl) cachedUrl = URL.createObjectURL(buildRingWav());
    return cachedUrl;
}
