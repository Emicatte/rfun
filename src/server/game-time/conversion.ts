/**
 * Money → game time. Kept apart from consumption: sessions never see currencies.
 *
 * Integer arithmetic only (BigInt), on minor units (cents). Fractions of a second are dropped,
 * never rounded up: $1.99 → 119 s, never 120 s. Amounts in a currency the policy does not list
 * are refused, not converted: an exchange-rate policy has to be decided first.
 */

export type ConversionPolicy = {
  /** Currencies this policy can convert, each with seconds per major unit and minor digits. */
  currencies: Record<string, { secondsPerUnit: number; minorDigits: number }>;
  /** Largest single conversion, in seconds (guards against absurd or mistyped amounts). */
  maxSeconds: number;
};

/** Commercial basis (to be confirmed per partner): 1 USD = 1 minute = 60 s. */
export const DEFAULT_POLICY: ConversionPolicy = {
  currencies: { USD: { secondsPerUnit: 60, minorDigits: 2 } },
  // $100,000 in one event. Larger events are refused for manual review rather than credited.
  maxSeconds: 6_000_000,
};

export type ConversionError = "invalid_amount" | "negative_amount" | "amount_too_small" | "amount_too_large" | "unsupported_currency";

export type Conversion =
  | { ok: true; seconds: number; currency: string; amountMinor: bigint; /** dropped fraction, in 1/(10^minorDigits) of a second */ remainder: number }
  | { ok: false; error: ConversionError };

/** `amountMinor` as an integer string ("1050" = $10.50) or a safe integer number. */
export function convertToSeconds(amountMinor: string | number | null | undefined, currency: string | null | undefined, policy: ConversionPolicy = DEFAULT_POLICY): Conversion {
  if (amountMinor === null || amountMinor === undefined) return { ok: false, error: "invalid_amount" };
  let minor: bigint;
  if (typeof amountMinor === "number") {
    if (!Number.isSafeInteger(amountMinor)) return { ok: false, error: "invalid_amount" };
    minor = BigInt(amountMinor);
  } else {
    const s = amountMinor.trim();
    if (!/^-?\d{1,18}$/.test(s)) return { ok: false, error: "invalid_amount" };
    minor = BigInt(s);
  }
  if (minor < 0n) return { ok: false, error: "negative_amount" };

  const code = typeof currency === "string" ? currency.trim().toUpperCase() : "";
  const rule = Object.prototype.hasOwnProperty.call(policy.currencies, code) ? policy.currencies[code] : undefined;
  if (!rule) return { ok: false, error: "unsupported_currency" };

  const scale = 10n ** BigInt(rule.minorDigits);
  const product = minor * BigInt(rule.secondsPerUnit);
  const seconds = product / scale; // BigInt division truncates: never credits more than paid for
  const remainder = Number(product % scale);
  if (seconds <= 0n) return { ok: false, error: "amount_too_small" };
  if (seconds > BigInt(policy.maxSeconds)) return { ok: false, error: "amount_too_large" };
  return { ok: true, seconds: Number(seconds), currency: code, amountMinor: minor, remainder };
}
