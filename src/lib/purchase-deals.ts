/**
 * MARG-style purchase deal / scheme helpers.
 *
 * Supports three explicit modes:
 * 1. "normal": Entered qty = billed qty = total received qty.
 * 2. "deal": Entered qty = TOTAL received qty INCLUDING proportional deal qty.
 *    e.g. Qty 10, Deal 10+2 -> Billed 8, Deal/Free 2, Total Received 10.
 *    e.g. Qty 20, Deal 10+2 -> Billed 16, Deal/Free 4, Total Received 20.
 * 3. "free_qty": Entered qty = Billed qty; Free qty is ADDITIONAL.
 *    e.g. Qty 10, Free 2 -> Billed 10, Free 2, Total Received 12.
 */

export type PurchaseSchemeMode = "normal" | "deal" | "free_qty";

export interface ParsedDealRatio {
  buyQty: number;
  freeQty: number;
  label: string;
}

export interface ResolvedPurchaseScheme {
  mode: PurchaseSchemeMode;
  enteredQuantity: number;
  billedQuantity: number;
  dealQuantity: number;
  freeQuantity: number;
  totalFreeQuantity: number;
  totalReceivedQuantity: number;
  dealLabel: string | null;
}

const DEAL_PATTERN = /^\s*(\d+(?:\.\d+)?)\s*[+:/]\s*(\d+(?:\.\d+)?)\s*$/;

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
 * Computes proportional deal qty included inside `totalQuantity` for DEAL mode.
 * e.g. totalQuantity=10, deal="10+2" -> 2; totalQuantity=20, deal="10+2" -> 4.
 */
export function calculateProportionalDealQty(
  totalQuantity: number,
  deal: string | null | undefined
): number {
  if (!Number.isFinite(totalQuantity) || totalQuantity <= 0) return 0;
  const parsed = parseDealRatio(deal);
  if (!parsed || parsed.freeQty === 0) return 0;
  const proportional = (totalQuantity * parsed.freeQty) / parsed.buyQty;
  return roundQty(Math.min(totalQuantity, Math.max(0, proportional)));
}

/**
 * Resolves a purchase line into billed, deal, manual free, and total received quantities.
 */
export function resolvePurchaseScheme(input: {
  mode?: PurchaseSchemeMode | null;
  quantity: number;
  freeQuantity?: number | null;
  dealLabel?: string | null;
}): ResolvedPurchaseScheme {
  const mode: PurchaseSchemeMode = input.mode ?? "normal";
  const enteredQuantity = Math.max(0, Number(input.quantity) || 0);

  if (mode === "deal") {
    const parsed = parseDealRatio(input.dealLabel);
    const dealQuantity = parsed
      ? calculateProportionalDealQty(enteredQuantity, parsed.label)
      : Math.min(enteredQuantity, Math.max(0, Number(input.freeQuantity) || 0));
    const billedQuantity = roundQty(Math.max(0, enteredQuantity - dealQuantity));
    return {
      mode: "deal",
      enteredQuantity,
      billedQuantity,
      dealQuantity,
      freeQuantity: 0,
      totalFreeQuantity: dealQuantity,
      totalReceivedQuantity: roundQty(enteredQuantity),
      dealLabel: parsed ? parsed.label : input.dealLabel?.trim() || null,
    };
  }

  if (mode === "free_qty") {
    const freeQuantity = roundQty(Math.max(0, Number(input.freeQuantity) || 0));
    return {
      mode: "free_qty",
      enteredQuantity,
      billedQuantity: roundQty(enteredQuantity),
      dealQuantity: 0,
      freeQuantity,
      totalFreeQuantity: freeQuantity,
      totalReceivedQuantity: roundQty(enteredQuantity + freeQuantity),
      dealLabel: null,
    };
  }

  return {
    mode: "normal",
    enteredQuantity,
    billedQuantity: roundQty(enteredQuantity),
    dealQuantity: 0,
    freeQuantity: 0,
    totalFreeQuantity: 0,
    totalReceivedQuantity: roundQty(enteredQuantity),
    dealLabel: null,
  };
}

/**
 * Effective landing rate per unit:
 * Eligible Inventory Cost / Total Received Quantity.
 */
export function effectiveLandingRate(input: {
  eligibleInventoryCost: number;
  totalReceivedQuantity: number;
}): number {
  const cost = Math.max(0, Number(input.eligibleInventoryCost) || 0);
  const totalQty = Math.max(0, Number(input.totalReceivedQuantity) || 0);
  if (totalQty <= 0) return 0;
  return roundQty(cost / totalQty);
}

/**
 * Legacy helper kept for compatibility: computes effective unit cost from billed/free/rate/discount.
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
  return effectiveLandingRate({
    eligibleInventoryCost: Math.max(0, billedQty * unitPrice - discount),
    totalReceivedQuantity: billedQty + freeQty,
  });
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
