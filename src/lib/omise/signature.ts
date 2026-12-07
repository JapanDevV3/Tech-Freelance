import { createHmac, timingSafeEqual } from "node:crypto";

export type OmiseSignatureInput = {
    rawBody: string;                 // the request body exactly as received — never re-serialized JSON
    signatureHeader: string | null;  // Omise-Signature
    timestampHeader: string | null;  // Omise-Signature-Timestamp
    secret: string;                  // Base64 webhook secret, exactly as shown in the dashboard
};

// Omise signs `${timestamp}.${rawBody}` with HMAC-SHA256, keyed by the Base64-DECODED secret.
// During a secret rotation the header carries two comma-separated hex signatures; either may match.
export function verifyOmiseSignature({ rawBody, signatureHeader, timestampHeader, secret }: OmiseSignatureInput): boolean {
    // A missing secret is our misconfiguration, not a bad request - fail loudly instead of rejecting every webhook
    if (!secret) throw new Error('Omise webhook secret is not configured');
    // Missing headers are bad input from the caller -> just "not valid"
    if( !signatureHeader || !timestampHeader ) return false;

    const expected = createHmac('sha256', Buffer.from(secret, 'base64'))
        .update(`${timestampHeader}.${rawBody}`, 'utf-8')
        .digest();

    return signatureHeader.split(',').some((candidate) => {
        // Non-hex input decodes to a shorter buffer; the length check also stops timingSafeEqual from throwing
        const given = Buffer.from(candidate.trim(), 'hex');
        return given.length === expected.length && timingSafeEqual(given, expected);
    })
}

// How old the signature is, for logging only. We do not reject on age:
// the webhook handler is replay-safe (event dedup + fresh API retrieve), and we don't yet
// know whether Omise re-signs retries with a new timestamp — rejecting could drop real events.
export function signatureAgeSeconds(timestampHeader: string, nowMs: number = Date.now()): number | null {
    const timestamp = Number(timestampHeader);
    if (!Number.isFinite(timestamp)) return null;
    return Math.round(Math.abs(nowMs / 1000 - timestamp));
}
