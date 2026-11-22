import { apiError } from "@/lib/api/errors";
import { signatureAgeSeconds, verifyOmiseSignature } from "@/lib/omise/signature";
import { OmiseEvent, omiseEventSchema } from "@/lib/validations/omise";
import { processOmiseEvent } from "@/services/payment-webhook.service";
import { NextResponse } from "next/server";

// Logged only — see signatureAgeSeconds for why old signatures are not rejected
const STALE_SIGNATURE_SECONDS = 5 * 60;

// Called by Omise, not a browser: there is no session — the HMAC signature IS the authentication.
// Status codes drive Omise's retries: 2xx = done, 4xx = bad request (retrying won't help),
// 5xx = our failure (redeliver later). Hence no handleRouteError here.
export async function POST(req: Request) {
    const rawBody = await req.text(); // raw text: the signature covers these exact bytes
    const timestamp = req.headers.get('omise-signature-timestamp');

    let valid: boolean;
    try {
        valid = verifyOmiseSignature({
            rawBody,
            signatureHeader: req.headers.get('omise-signature'),
            timestampHeader: timestamp,
            secret: process.env.OMISE_WEBHOOK_SECRET ?? '',
        })
    } catch (err) {
        console.error('[omise-webhook] misconfigured', err); // missing secret: loud 500, never a silent 401
        return apiError('INTERNAL', 500);
    }

    if (!valid) return apiError('UNAUTHENTICATED', 401);

    const age = timestamp ? signatureAgeSeconds(timestamp) : null;
    if (age !== null && age > STALE_SIGNATURE_SECONDS) console.warn('[omise-webhook] old signature', { age });

    let event: OmiseEvent;
    try {
        event = omiseEventSchema.parse(JSON.parse(rawBody));
    } catch {
        // Signed by Omise but not a shape we can route — redelivering it will not change that
        console.warn('[omise-webhook] unreadable payload');
        return apiError('BAD_REQUEST', 400);
    }

    try {
        await processOmiseEvent(event);
        return new NextResponse(null, { status: 200 });
    } catch (err) {
        // processed_at is still null, so the redelivery will be processed
        console.error('[omise-webhook] processing failed', { eventId: event.id, key: event.key }, err);
        return apiError('INTERNAL', 500);
    }
}
