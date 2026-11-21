import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { signatureAgeSeconds, verifyOmiseSignature } from './signature';

// Known-answer vector, computed OUTSIDE this codebase with a plain Node script.
// If both the implementation and the sign() helper below had the same bug,
// every other test would still pass — this one would not.
const SECRET = 'dGVzdC13ZWJob29rLXNlY3JldC1mb3ItdW5pdC10ZXN0cw==';
const TIMESTAMP = '1763700000';
const BODY = '{"object":"event","id":"evnt_test_1","key":"charge.complete"}';
const KNOWN_SIGNATURE = 'b16118de9632d4f9ea4daea618cbce6d9c84a468d96f03d56f2b0c6c57195ab4';

const sign = (body: string, timestamp: string, secret: string) =>
    createHmac('sha256', Buffer.from(secret, 'base64')).update(`${timestamp}.${body}`).digest('hex');

const verify = (overrides: Partial<Parameters<typeof verifyOmiseSignature>[0]> = {}) =>
    verifyOmiseSignature({
        rawBody: BODY,
        signatureHeader: KNOWN_SIGNATURE,
        timestampHeader: TIMESTAMP,
        secret: SECRET,
        ...overrides,
    });

describe('verifyOmiseSignature', () => {
    it('accepts the known-answer signature', () => expect(verify()).toBe(true));

    it('accepts either signature during secret rotation', () => {
        const oldSecretSignature = sign(BODY, TIMESTAMP, Buffer.from('old-secret').toString('base64'));
        expect(verify({ signatureHeader: `${oldSecretSignature},${KNOWN_SIGNATURE}` })).toBe(true);
        expect(verify({ signatureHeader: `${KNOWN_SIGNATURE}, ${oldSecretSignature}` })).toBe(true);
    });

    it('rejects a tampered body', () =>
        expect(verify({ rawBody: BODY.replace('charge.complete', 'charge.create') })).toBe(false));

    it('rejects a body that differs only in whitespace', () =>
        expect(verify({ rawBody: JSON.stringify(JSON.parse(BODY), null, 1) })).toBe(false));

    it('rejects a different timestamp', () =>
        expect(verify({ timestampHeader: '1763700001' })).toBe(false));

    it('rejects a signature made with another secret', () =>
        expect(verify({ secret: Buffer.from('attacker-secret').toString('base64') })).toBe(false));

    it.each([null, ''])('rejects a missing signature header (%j)', (signatureHeader) =>
        expect(verify({ signatureHeader })).toBe(false));

    it.each([null, ''])('rejects a missing timestamp header (%j)', (timestampHeader) =>
        expect(verify({ timestampHeader })).toBe(false));

    it.each(['deadbeef', 'not-hex-at-all', KNOWN_SIGNATURE.slice(0, -2), ','])(
        'rejects a malformed signature without throwing (%s)', (signatureHeader) =>
            expect(verify({ signatureHeader })).toBe(false));

    it('throws when the secret is not configured', () =>
        expect(() => verify({ secret: '' })).toThrow());
});

describe('signatureAgeSeconds', () => {
    it('measures the distance from now', () =>
        expect(signatureAgeSeconds('1763700000', 1763700090_000)).toBe(90));
    it('returns null for a non-numeric timestamp', () =>
        expect(signatureAgeSeconds('abc')).toBeNull());
});
