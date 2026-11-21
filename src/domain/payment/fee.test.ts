import { describe, expect, it } from 'vitest';
import { splitPayment } from './fee';

describe('splitPayment', () => {
    it('takes 10% for the platform', () =>
        expect(splitPayment(100000)).toEqual({ amount: 100000, platformFee: 10000, technicianNet: 90000 }));

    // 105 satang × 10% = 10.5 → rounds up to 11; the technician gets the remaining 94
    it('rounds half a satang up', () =>
        expect(splitPayment(105)).toEqual({ amount: 105, platformFee: 11, technicianNet: 94 }));

    it('rounds down below half a satang', () =>
        expect(splitPayment(104).platformFee).toBe(10));

    // The accounting invariant: nothing is created or lost by rounding
    it.each([1, 3, 99, 105, 12345, 999999])('parts always add back to %i', (amount) => {
        const { platformFee, technicianNet } = splitPayment(amount);
        expect(platformFee + technicianNet).toBe(amount);
    });

    it.each([0, -100, 10.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])(
        'rejects %s', (amount) =>
            expect(() => splitPayment(amount)).toThrow(RangeError));
});
