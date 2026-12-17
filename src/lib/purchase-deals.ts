/**
 * MARG-style purchase deal / scheme helpers (e.g., 10+2, 20+3).
 *
 * In pharmacy & distribution billing:
 * - `billedQty` is what the supplier invoices and charges GST on.
 * - `freeQty` is the bonus/scheme quantity received at zero cost.
 * - Total stock IN = `billedQty + freeQty` (converted to base units).
 * - Effective unit cost (landing rate) = `(billedQty * unitPrice - discount) / (billedQty + freeQty)`.
 */

export interface ParsedDealRatio {
  buyQty: number;
  freeQty: number;
  label: string;
}

const DEAL_PATTERN = /^\s*(\d+(?:\.\d+)?)\s*[+:/]\s*(\d+(?:\.\d+)?)\s*$/;

/**
 * Parses a deal string such as `"10+2"`, `"20 + 3"`, `"10:2"`, or `"10/2"`.
 * Returns `null` when the string is empty or not a valid positive ratio.
 */
export function parseDealRatio(deal: string | null | undefined): ParsedDealRatio | null {
  if (!deal) return null;
  const match = DEAL_PATTERN.exec(deal);
  if (!match) return null;
  const buyQty = Number(match[1]);
  const freeQty = Number(match[2]);
  if (!Number.isFinite(buyQty) || !Number.isFinite(freeQty) || buyQty <= 0 || freeQty < 0) {
    return null;
  }
  return {
    buyQty,
    freeQty,
    label: `${buyQty}+${freeQty}`,
  };
}

/**
 * Calculates free quantity from a billed quantity and a MARG-style deal ratio.
 *
 * Uses slab-based scheme multiplication (standard in pharmacy distribution):
 * e.g. for `"10+2"`, buying 10 -> 2 free, buying 15 -> 2 free, buying 20 -> 4 free.
 */
export function calculateDealFreeQty(
  billedQty: number,
  deal: string | null | undefined
): number {
  if (!Number.isFinite(billedQty) || billedQty <= 0) return 0;
  const parsed = parseDealRatio(deal);
  if (!parsed || parsed.freeQty === 0) return 0;
  const slabs = Math.floor((billedQty + 1e-9) / parsed.buyQty);
  return roundQty(slabs * parsed.freeQty);
}

/**
 * Effective landing rate per unit after free quantity and line discount.
 * Used for batch purchasePrice & stock valuation so margins reflect the deal.
 */
export function effectiveUnitCost(input: {
  billedQty: number;
  freeQty: number;
  unitPrice: number;
  discount?: number;
}): number {
  const billedQty = Math.max(0, Number(input.billedQty) || 0);
  const freeQty = Math.max(0, Number(input.freeQty) || 0);
  const unitPrice = Math.max(0, Number(input.unitPrice) || 0);
  const discount = Math.max(0, Number(input.discount) || 0);
  const totalQty = billedQty + freeQty;
  if (totalQty <= 0) return 0;
  const netCost = Math.max(0, billedQty * unitPrice - discount);
  return Math.round((netCost / totalQty) * 10000) / 10000;
}

export function formatDealSummary(
  billedQty: number,
  freeQty: number,
  unitLabel: string
): string {
  const safeBilled = Math.max(0, Number(billedQty) || 0);
  const safeFree = Math.max(0, Number(freeQty) || 0);
  if (safeFree <= 0) return `${safeBilled} ${unitLabel}`;
  return `${safeBilled} + ${safeFree} free (${roundQty(safeBilled + safeFree)} ${unitLabel})`;
}

function roundQty(value: number): number {
  return Math.round(value * 10000) / 10000;
}
