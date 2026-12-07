import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

// One row per Omise webhook event recevied.
// event_id is Omise's own id (event_...). As the primary key it IS the dedup check:
// a redelivered event hits the key instead of being recorded twice.
export const paymentEvents = pgTable('payment_events', {
    eventId: text('event_id').primaryKey(),
    // text, not an enum: Omise may add new keys at any time, and an enum would make the INSERT fail
    key: text('key').notNull(), // e.g. 'charge.complete'
    objectId: text('object_id'), // data.id (chrg_…, trsf_…, recp_…) — to trace back without storing the payload
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    // null = received but not finished (crash, API timeout) → a redelivery must process it again
    processedAt: timestamp('processed_at', { withTimezone: true }),
})
