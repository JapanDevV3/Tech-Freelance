import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Replaces the service (and with it the DB + Omise client) before route.ts is imported
vi.mock('@/services/payment-webhook.service', () => ({ processOmiseEvent: vi.fn() }));

import { processOmiseEvent } from '@/services/payment-webhook.service';
import { POST } from './route';

const SECRET = Buffer.from('route-test-secret').toString('base64');
// transfer.fail cannot be triggered from the Omise test dashboard — a signed fake event can
const EVENT = {
    object: 'event',
    id: 'evnt_test_abc123',
    key: 'transfer.fail',
    data: { object: 'transfer', id: 'trsf_test_abc123' },
};
const nowSeconds = () => String(Math.floor(Date.now() / 1000));

function signedRequest(body: string, { secret = SECRET, timestamp = nowSeconds() } = {}) {
    const signature = createHmac('sha256', Buffer.from(secret, 'base64'))
        .update(`${timestamp}.${body}`)
        .digest('hex');
    return new Request('http://localhost/api/v1/omise/webhook', {
        method: 'POST',
        body,
        headers: { 'Omise-Signature': signature, 'Omise-Signature-Timestamp': timestamp },
    });
}

beforeEach(() => {
    vi.stubEnv('OMISE_WEBHOOK_SECRET', SECRET);
    vi.mocked(processOmiseEvent).mockResolvedValue('processed');
    vi.spyOn(console, 'error').mockImplementation(() => {}); // expected errors would only clutter output
    vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.mocked(processOmiseEvent).mockReset();
});

describe('POST /api/v1/omise/webhook', () => {
    it('hands a correctly signed event to the service', async () => {
        const res = await POST(signedRequest(JSON.stringify(EVENT)));
        expect(res.status).toBe(200);
        expect(processOmiseEvent).toHaveBeenCalledWith(EVENT);
    });

    it('rejects a forged signature without touching the service', async () => {
        const forged = signedRequest(JSON.stringify(EVENT), { secret: Buffer.from('attacker').toString('base64') });
        const res = await POST(forged);
        expect(res.status).toBe(401);
        expect(processOmiseEvent).not.toHaveBeenCalled();
    });

    it('rejects an unsigned request', async () => {
        const res = await POST(new Request('http://localhost/api/v1/omise/webhook', {
            method: 'POST', body: JSON.stringify(EVENT),
        }));
        expect(res.status).toBe(401);
        expect(processOmiseEvent).not.toHaveBeenCalled();
    });

    it('answers 400 to a signed payload it cannot route', async () => {
        const res = await POST(signedRequest('{"object":"event","id":"not-an-event-id"}'));
        expect(res.status).toBe(400);
        expect(processOmiseEvent).not.toHaveBeenCalled();
    });

    it('accepts extra fields Omise may add later', async () => {
        const withExtras = { ...EVENT, livemode: false, created_at: '2026-11-22T00:00:00Z' };
        const res = await POST(signedRequest(JSON.stringify(withExtras)));
        expect(res.status).toBe(200);
    });

    it('still accepts an old signature — the handler is replay-safe', async () => {
        const res = await POST(signedRequest(JSON.stringify(EVENT), { timestamp: '1700000000' }));
        expect(res.status).toBe(200);
    });

    it('answers 500 so Omise redelivers when processing fails', async () => {
        vi.mocked(processOmiseEvent).mockRejectedValue(new Error('database down'));
        const res = await POST(signedRequest(JSON.stringify(EVENT)));
        expect(res.status).toBe(500);
    });

    it('answers 500, not 401, when the secret is not configured', async () => {
        vi.stubEnv('OMISE_WEBHOOK_SECRET', '');
        const res = await POST(signedRequest(JSON.stringify(EVENT)));
        expect(res.status).toBe(500);
    });
});
