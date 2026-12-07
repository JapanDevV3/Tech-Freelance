import 'server-only';
import { OmiseApiError, OmiseUnavailableError } from './errors';
import { isOmiseId, type OmiseIdPrefix } from './ids';

const API_BASE = 'https://api.omise.co';
// Long enough for a slow Omise call, short enough that our webhook still answers Omise in time
const TIMEOUT_MS = 10_000;

// Only the fields this app reads. Omise returns many more; typing them all would be guesswork.
export type OmiseCharge = {
    object: 'charge';
    id: string;
    status: 'pending' | 'successful' | 'failed' | 'expired' | 'reversed';
    amount: number;                 // satang
    currency: string;
    paid: boolean;
    refunded_amount: number;
    failure_code: string | null;
    expires_at: string | null;
    metadata: Record<string, string>;
}

export type OmiseTransfer = {
    object: 'transfer';
    id: string;
    amount: number;
    fee: number;
    sent: boolean;
    paid: boolean;
    failure_code: string | null;
    failure_message: string | null;
    metadata: Record<string, string>;
}

export type OmiseRecipient = {
    object: 'recipient';
    id: string;
    verified: boolean;
    active: boolean;
};

function authorizationHeader(): string {
    const key = process.env.OMISE_SECRET_KEY;
    if (!key) throw new Error('OMISE_SECRET_KEY is not set');

    // HTTP Basic auth: the secret key is the username, the password is empty
    return `Basic ${Buffer.from(`${key}:`).toString('base64')}`;
}

async function omiseGet<T>(path: string): Promise<T> {
    // Built OUTSIDE the try below: a missing key is our misconfiguration and must not be
    // reported as "Omise is unavailable"
    const headers = { Authorization: authorizationHeader(), Accept: 'application/json' };

    let res: Response;
    try {
        res = await fetch(`${API_BASE}${path}`, {
            headers,
            signal: AbortSignal.timeout(TIMEOUT_MS),
            cache: 'no-store', // payment state must never come from a cache
        })
    } catch (err) {
        // Timeout or network failure: we never got an answer
        throw new OmiseUnavailableError(`GET ${path} failed: ${(err as Error).name}`, { cause: err });
    }

    if (res.status >= 500) throw new OmiseUnavailableError(`GET ${path} returned ${res.status}`);

    const body = (await res.json().catch(() => undefined)) as
        | (T & { object?: string; code?: string; message?: string })
        | undefined;
    // A cut-off or non-JSON response is not a real answer either
    if (body === undefined) throw new OmiseUnavailableError(`GET ${path} returned an unreadable body`);

    if (!res.ok || body.object === 'error') {
        throw new OmiseApiError(res.status, body.code ?? 'unknown', body.message ?? res.statusText);
    }
    return body;
}

function retrieve<T>(prefix: OmiseIdPrefix, collection: string, id: string): Promise<T> {
    // Callers validate ids from payloads first; this is the last line of defence
    if (!isOmiseId(prefix, id)) throw new Error(`Not a valid Omise ${prefix} id`);
    return omiseGet<T>(`/${collection}/${id}`);
}

export const retrieveCharge = (id: string) => retrieve<OmiseCharge>('chrg', 'charges', id);
export const retrieveTransfer = (id: string) => retrieve<OmiseTransfer>('trsf', 'transfers', id);
export const retrieveRecipient = (id: string) => retrieve<OmiseRecipient>('recp', 'recipients', id);
