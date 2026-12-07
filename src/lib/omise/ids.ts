export type OmiseIdPrefix = 'chrg' | 'trsf' | 'recp' | 'rfnd' | 'evnt';

// Omise ids look like chrg_test_69pzkc9du4lnhu568wh (test) or chrg_5vcd3h1xpvyzm2mk12d (live).
// Ids from a webhook payload are untrusted and end up in a URL path, so only this exact
// shape is allowed — "chrg_x/../../transfers" must never reach fetch().
export function isOmiseId(prefix: OmiseIdPrefix, value: unknown): value is string {
    return typeof value === 'string' && new RegExp(`^${prefix}_(test_)?[a-z0-9]+$`).test(value);
}
