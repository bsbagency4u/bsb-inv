/**
 * Multi-mode barcode generation & standard Code 128B / EAN-13 utilities.
 *
 * Supports all common SaaS / MARG ERP barcode workflows:
 * - "scan": Manufacturer barcode scanned or typed (EAN-13, UPC-A, etc.)
 * - "unique_ean13": Auto-generated unique in-store EAN-13 (GS1 prefix 200 + check digit)
 * - "unique_code128": Auto-generated unique alphanumeric Code 128
 * - "common": Shared/common barcode for grouped or loose items
 */

export type BarcodeMode = "scan" | "unique_ean13" | "unique_code128" | "common";

export const BARCODE_MODE_OPTIONS: Array<{
  value: BarcodeMode;
  label: string;
  hint: string;
}> = [
  {
    value: "scan",
    label: "Scan / Manual (Manufacturer)",
    hint: "Scan the barcode printed on the box/strip or type it.",
  },
  {
    value: "unique_ean13",
    label: "Unique EAN-13 (In-store)",
    hint: "Auto-generates a unique 13-digit in-store barcode (200…).",
  },
  {
    value: "unique_code128",
    label: "Unique Code 128 (Alpha)",
    hint: "Auto-generates a unique alphanumeric Code 128 barcode.",
  },
  {
    value: "common",
    label: "Common / Shared Code",
    hint: "Use a shared barcode across grouped or multi-pack items.",
  },
];

/** Standard GS1 Mod-10 check digit for 12-digit EAN-13 payload. */
export function computeEan13CheckDigit(first12: string): string {
  if (!/^\d{12}$/.test(first12)) {
    throw new Error("EAN-13 payload must be 12 digits.");
  }
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const digit = Number(first12[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  return String((10 - (sum % 10)) % 10);
}

export function isValidEan13(code: string): boolean {
  const trimmed = code.trim();
  if (!/^\d{13}$/.test(trimmed)) return false;
  return computeEan13CheckDigit(trimmed.slice(0, 12)) === trimmed[12];
}

export function generateUniqueBarcode(options: {
  format: "ean13" | "code128";
  existingBarcodes?: Iterable<string | null | undefined>;
  prefix?: string;
}): string {
  const taken = new Set<string>();
  for (const code of options.existingBarcodes ?? []) {
    const normalized = code?.trim().toLowerCase();
    if (normalized) taken.add(normalized);
  }

  for (let attempt = 0; attempt < 50; attempt += 1) {
    let candidate: string;
    if (options.format === "ean13") {
      // GS1 in-store restricted circulation prefix 200-299
      const random9 = String(Math.floor(100_000_000 + Math.random() * 900_000_000));
      const first12 = `200${random9}`;
      candidate = `${first12}${computeEan13CheckDigit(first12)}`;
    } else {
      const cleanPrefix = (options.prefix ?? "BSB").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 4) || "BSB";
      const token = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "0");
      candidate = `${cleanPrefix}-${token}`;
    }
    if (!taken.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  return options.format === "ean13"
    ? `200${String(Date.now()).slice(-9)}${computeEan13CheckDigit(`200${String(Date.now()).slice(-9)}`)}`
    : `BSB-${Date.now().toString(36).toUpperCase()}`;
}

/**
 * Code 128B module widths (bars & spaces alternating, 6 elements per symbol, 11 modules).
 * Values 0..95 cover ASCII 32..127; 104 = Start B; 106 = Stop (7 elements, 13 modules).
 */
const CODE128_PATTERNS: string[] = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];

function patternToBits(pattern: string): string {
  let bits = "";
  for (let i = 0; i < pattern.length; i += 1) {
    const width = Number(pattern[i]);
    bits += (i % 2 === 0 ? "1" : "0").repeat(width);
  }
  return bits;
}

/**
 * Encodes an ASCII string into a Code 128B binary bar/space string (`1` = bar, `0` = space).
 * Returns `null` if the string is empty or contains non-Code128B characters.
 */
export function encodeCode128B(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const codes: number[] = [];
  for (let i = 0; i < trimmed.length; i += 1) {
    const charCode = trimmed.charCodeAt(i);
    if (charCode < 32 || charCode > 127) return null;
    codes.push(charCode - 32);
  }

  const startCode = 104;
  let checksum = startCode;
  for (let i = 0; i < codes.length; i += 1) {
    checksum += codes[i] * (i + 1);
  }
  const checkSymbol = checksum % 103;
  const stopCode = 106;

  const symbols = [startCode, ...codes, checkSymbol, stopCode];
  return symbols.map((sym) => patternToBits(CODE128_PATTERNS[sym])).join("");
}

/**
 * Renders a crisp, scannable inline SVG for Code 128B barcodes.
 */
export function barcodeSvgMarkup(
  value: string,
  options: { height?: number; showText?: boolean } = {}
): string {
  const trimmed = value.trim();
  const bits = encodeCode128B(trimmed);
  if (!bits) return "";
  const height = options.height ?? 36;
  const showText = options.showText ?? true;
  const quietZone = 6;
  const totalWidth = bits.length + quietZone * 2;
  const textHeight = showText ? 12 : 0;
  const totalHeight = height + textHeight;

  const rects: string[] = [];
  let i = 0;
  while (i < bits.length) {
    if (bits[i] === "1") {
      let run = 1;
      while (i + run < bits.length && bits[i + run] === "1") run += 1;
      rects.push(`<rect x="${quietZone + i}" y="0" width="${run}" height="${height}" fill="#111" />`);
      i += run;
    } else {
      i += 1;
    }
  }

  const escaped = trimmed
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const textEl = showText
    ? `<text x="${totalWidth / 2}" y="${height + 10}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="9" fill="#111">${escaped}</text>`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${totalHeight}" width="100%" height="${totalHeight}" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges"><rect width="${totalWidth}" height="${totalHeight}" fill="#fff" />${rects.join("")}${textEl}</svg>`;
}
