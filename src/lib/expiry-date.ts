/**
 * Pharmacy-friendly MM-YY expiry date helpers (MARG ERP style).
 *
 * Medicine packs print expiry as MM/YY or MM-YY (e.g. "08-27" = August 2027).
 * Internally, the database stores ISO dates (YYYY-MM-DD), using the last day
 * of the expiry month so the batch remains sellable through that month.
 */

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Parses `MM-YY`, `MM/YY`, `MMYY`, `MM-YYYY`, or `YYYY-MM-DD` into an ISO `YYYY-MM-DD` date.
 * Returns `null` if the input is incomplete or invalid.
 */
export function parseExpiryInput(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return null;

  // Already ISO YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= lastDayOfMonth(year, month)) {
      return trimmed;
    }
    return null;
  }

  // MM-YY, MM/YY, or MMYY
  const mmyy = /^(\d{1,2})\s*[-/]?\s*(\d{2})$/.exec(trimmed);
  if (mmyy) {
    const month = Number(mmyy[1]);
    const year = 2000 + Number(mmyy[2]);
    if (month < 1 || month > 12) return null;
    const day = lastDayOfMonth(year, month);
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  // MM-YYYY or MM/YYYY
  const mmyyyy = /^(\d{1,2})\s*[-/]\s*(\d{4})$/.exec(trimmed);
  if (mmyyyy) {
    const month = Number(mmyyyy[1]);
    const year = Number(mmyyyy[2]);
    if (month < 1 || month > 12 || year < 1900 || year > 2199) return null;
    const day = lastDayOfMonth(year, month);
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  return null;
}

/** Formats an ISO `YYYY-MM-DD` date into `MM-YY` for display in pharmacy inputs. */
export function formatExpiryMmYy(isoDate: string | null | undefined): string {
  const trimmed = (isoDate ?? "").trim();
  if (!trimmed) return "";
  const match = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(trimmed);
  if (!match) return trimmed;
  return `${match[2]}-${match[1].slice(-2)}`;
}
