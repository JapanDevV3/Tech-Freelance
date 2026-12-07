// Omise answered and refused (declined card, unknown id, already refunded…).
// The outcome is KNOWN: nothing happened on Omise's side.
export class OmiseApiError extends Error {
    constructor(readonly status: number, readonly code: string, message: string) {
        super(`Omise ${status} ${code}: ${message}`);
        this.name = 'OmiseApiError';
    }
}

// No definitive answer: timeout, network failure, or an Omise 5xx.
// For a write the outcome is UNKNOWN — it may have happened. Never blindly retry a transfer
// after this error; reconcile first (look the object up by its metadata).
export class OmiseUnavailableError extends Error {
    constructor(message: string, option?: { cause?: unknown }) {
        super(message, option);
        this.name = 'OmiseUnavailableError';
    }
}
