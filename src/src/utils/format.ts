export const TOKEN_DECIMALS = 6n;
const DECIMAL_FACTOR = 10n ** TOKEN_DECIMALS;

export function toTokenUnits(input: string): bigint {
  const sanitized = input.trim();
  if (!sanitized) {
    return 0n;
  }

  if (!/^\d*\.?\d*$/.test(sanitized)) {
    return 0n;
  }

  const [whole, fraction = ""] = sanitized.split(".");
  const wholePart = whole ? BigInt(whole) : 0n;
  const fractionPart = fraction.padEnd(Number(TOKEN_DECIMALS), "0").slice(0, Number(TOKEN_DECIMALS));

  return wholePart * DECIMAL_FACTOR + BigInt(fractionPart || "0");
}

export function formatToken(amount: bigint): string {
  const whole = amount / DECIMAL_FACTOR;
  const fraction = (amount % DECIMAL_FACTOR).toString().padStart(Number(TOKEN_DECIMALS), "0");
  const trimmedFraction = fraction.replace(/0+$/, "");

  return trimmedFraction ? `${whole.toString()}.${trimmedFraction}` : whole.toString();
}

export function formatPercent(numerator: bigint, denominator: bigint): string {
  if (denominator === 0n) {
    return "0%";
  }

  const scaled = (numerator * 10000n) / denominator;
  const whole = scaled / 100n;
  const fraction = (scaled % 100n).toString().padStart(2, "0");
  return `${whole.toString()}.${fraction}%`;
}
