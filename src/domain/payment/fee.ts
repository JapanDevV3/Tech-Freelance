// Platform commission in basis points: 1000 bps = 10%.
// Integer basis points keep money math in integers — no floating-point drift.

export const PLATFORM_FEE_BPS = 1000;

export type PaymentSplit = {
    amount: number;  // what the customer paid, in satang
    platformFee: number; // what the platform keeps, in satang
    technicianNet: number; // what the technician earns, in satang
}

// The fee is rounded to the nearest satang (half rounds up). The technician gets the
// remainder, so the two parts always add back to exactly the amount paid.
export function splitPayment(amount: number): PaymentSplit {
    // A bad amount here is a programing error, not a bussiness rule - fail loudly
    if (!Number.isSafeInteger(amount) || amount <= 0) {
        throw new RangeError(`Invalid payment amount: ${amount}`);
    }

    const platformFee = Math.round((amount * PLATFORM_FEE_BPS) / 10_000);
    return { amount, platformFee, technicianNet: amount - platformFee }

}
