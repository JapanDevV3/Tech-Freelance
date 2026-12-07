import { z } from 'zod';
import { isOmiseId } from '@/lib/omise/ids';

// The webhook envelope. Only the routing fields are read from it — the object's state is
// always re-fetched from the Omise API, never trusted from this payload.
// Deliberately NOT .strict(): Omise may add fields at any time, and rejecting them would drop real events.
export const omiseEventSchema = z.object({
    object: z.literal('event'),
    id: z.string().refine((value) => isOmiseId('evnt', value)),
    key: z.string().min(1).max(100),        // e.g. 'charge.complete'
    data: z.object({
        object: z.string(),                  // 'charge' | 'refund' | 'transfer' | ...
        id: z.string().min(1).max(100),
        // On refund objects: the refunded charge. unknown, not string — other object types may
        // carry a differently shaped `charge`, and a wrong guess here would reject the whole event.
        charge: z.unknown().optional(),
    }),
})

export type OmiseEvent = z.infer<typeof omiseEventSchema>;
