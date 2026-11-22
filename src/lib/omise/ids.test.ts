import { describe, expect, it } from "vitest";
import { isOmiseId } from "./ids";

describe('isOmiseId', () => {
    it.each(['chrg_test_69pzkc9du4lnhu568wh', 'chrg_5vcd3h1xpvyzm2mk12d'])('accepts %s', (id) =>
        expect(isOmiseId('chrg', id)).toBe(true));

    it.each(['chrg_test_69pzkc9du4lnhu568wh', 'chrg_5vcd3h1xpvyzm2mk12d'])('accepts %s', (id) =>
        expect(isOmiseId('chrg', id)).toBe(true));

    it.each([
        'trsf_test_69pzy49awwjle7yjoqq',   // right shape, wrong object type
        'chrg_test_abc/../../transfers',   // path traversal
        'chrg_test_abc?expand=all',        // query injection
        'chrg_test_ABC',                   // unexpected case
        'chrg_', 'chrg_test_',             // nothing after the prefix
        ' chrg_test_abc',                  // surrounding whitespace
        123, null, undefined, {},
    ])('rejects %j', (id) => expect(isOmiseId('chrg', id)).toBe(false));
})
