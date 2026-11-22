import { db } from "@/db/client";
import { paymentEvents } from "@/db/schema";
import { retrieveCharge, retrieveRecipient, retrieveTransfer } from "@/lib/omise/client";
import { isOmiseId, OmiseIdPrefix } from "@/lib/omise/ids";
import { OmiseEvent } from "@/lib/validations/omise";
import { eq } from "drizzle-orm";

export type WebhookOutCome = 'processed' | 'duplicate';

export async function processOmiseEvent(event: OmiseEvent): Promise<WebhookOutCome> {
    if (!(await claimEvent(event))) return 'duplicate';

    await dispatch(event);

    // Only after every side effect succeeded. A crash before this line leaves processed_at null,
    // so Omise's redelivery is processed again instead of being skipped as "already seen".
    await db.update(paymentEvents)
        .set({ processedAt: new Date() })
        .where(eq(paymentEvents.eventId, event.id));
    return 'processed';
}

// true = this event still needs processing (brand new, or an earlier attempt did not finish)
async function claimEvent(event: OmiseEvent): Promise<boolean> {
    const inserted = await db
        .insert(paymentEvents)
        .values({ eventId: event.id, key: event.key, objectId: event.data.id })
        .onConflictDoNothing({ target: paymentEvents.eventId })
        .returning({ eventId: paymentEvents.eventId });

    if (inserted.length > 0) return true;

    const [existing] = await db
        .select({ processedAt: paymentEvents.processedAt })
        .from(paymentEvents)
        .where(eq(paymentEvents.eventId, event.id));
    return existing?.processedAt == null;
}

async function dispatch(event: OmiseEvent): Promise<void> {
    const resource = event.key.split('.')[0];

    switch (resource) {
        case 'charge':
            return handleCharge(event.data.id);
        case 'refund':
            // The payload is the refund (rfnd_…); our payment row tracks its charge
            return handleCharge(event.data.charge);
        case 'transfer':
            return handleTransfer(event.data.id);
        case 'recipient':
            return handleRecipient(event.data.id);
        default:
            console.info('[omise-webhook] ignored', { key: event.key });
    }
}

// PR-1 handlers fetch and log only.
// PR-2 replaces handleCharge; PR-4 replaces handleTransfer and handleRecipient.
async function handleCharge(chargeId: unknown): Promise<void> {
    if (!isOmiseId('chrg', chargeId)) return warnUnexpectedId('chrg', chargeId);
    const charge = await retrieveCharge(chargeId);
    console.info('[omise-webhook] charge', {
        id: charge.id, status: charge.status, refunded: charge.refunded_amount, orderId: charge.metadata.order_id,
    });
}

async function handleTransfer(transferId: unknown): Promise<void> {
    if (!isOmiseId('trsf', transferId)) return warnUnexpectedId('trsf', transferId);
    const transfer = await retrieveTransfer(transferId);
    console.info('[omise-webhook] transfer', {
        id: transfer.id, sent: transfer.sent, paid: transfer.paid, failure: transfer.failure_code,
    });
}

async function handleRecipient(recipientId: unknown): Promise<void> {
    if (!isOmiseId('recp', recipientId)) return warnUnexpectedId('recp', recipientId);
    const recipient = await retrieveRecipient(recipientId);
    console.info('[omise-webhook] recipient', {
        id: recipient.id, verified: recipient.verified, active: recipient.active,
    });
}

// A signed event pointing at something that is not an id of the expected kind:
// retrying cannot fix it, so log it and let the event count as processed
function warnUnexpectedId(prefix: OmiseIdPrefix, value: unknown): void {
    console.warn('[omise-webhook] unexpected object id', { prefix, value });
}
