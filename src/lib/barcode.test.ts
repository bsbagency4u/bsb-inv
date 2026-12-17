import { describe, expect, it } from "vitest";
import {
  barcodeSvgMarkup,
  computeEan13CheckDigit,
  encodeCode128B,
  generateUniqueBarcode,
  isValidEan13,
} from "./barcode";

describe("barcode", () => {
  it("computes and validates EAN-13 check digits", () => {
    expect(computeEan13CheckDigit("890123456789")).toBe("0");
    expect(isValidEan13("8901234567890")).toBe(true);
    expect(isValidEan13("8901234567899")).toBe(false);
    expect(isValidEan13("123")).toBe(false);
  });

  it("generates unique EAN-13 and Code 128 barcodes avoiding existing codes", () => {
    const ean = generateUniqueBarcode({
      format: "ean13",
      existingBarcodes: ["2001112223338"],
    });
    expect(isValidEan13(ean)).toBe(true);
    expect(ean.startsWith("200")).toBe(true);

    const code128 = generateUniqueBarcode({
      format: "code128",
      prefix: "MED",
      existingBarcodes: ["MED-000001"],
    });
    expect(code128).toMatch(/^MED-[A-Z0-9]{6}$/);
  });

  it("encodes Code 128B and renders scannable SVG markup", () => {
    const bits = encodeCode128B("BSB-123456");
    expect(bits).toBeTruthy();
    expect(bits).toMatch(/^[01]+$/);
    expect(encodeCode128B("")).toBeNull();

    const svg = barcodeSvgMarkup("8901234567899");
    expect(svg).toContain("<svg");
    expect(svg).toContain("<rect");
    expect(svg).toContain("8901234567899");
  });
});
