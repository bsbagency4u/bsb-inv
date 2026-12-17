/**
 * Business type and product attribute configuration.
 *
 * Business behaviour must remain configuration-driven. UI components must not
 * branch on business type strings (e.g. `if (businessType === "pharmacy")`).
 * Instead they should read from this registry.
 */

export type AttributeType = "text" | "number" | "date" | "boolean" | "select";

export interface ProductAttributeDefinition {
  key: string;
  label: string;
  type: AttributeType;
  options?: string[];
  required?: boolean;
  placeholder?: string;
  group: "identity" | "variation" | "compliance" | "sourcing" | "pricing" | "stock";
}

export interface DefaultUnitPreset {
  name: string;
  code: string;
}

export interface DefaultCategoryPreset {
  name: string;
  description: string;
}

export interface DefaultBrandPreset {
  name: string;
  description: string;
}

export interface DefaultProductPreset {
  name: string;
  sku: string;
  barcode: string;
  unit: string;
  packUnit?: string | null;
  unitsPerPack?: number;
  hsn: string;
  gstRate: number;
  purchasePrice: number;
  salePrice: number;
  mrp: number;
  categoryName?: string;
  brandName?: string;
  attributes?: Record<string, string | number | boolean | null>;
}

export interface BusinessTypeDefinition {
  slug: string;
  label: string;
  description: string;
  /** Default product attributes for businesses of this type. */
  productAttributes: ProductAttributeDefinition[];
  /** Suggested navigation shortcuts. */
  highlights: string[];
  /** Whether purchase entry supports MARG-style deal / free quantity schemes (e.g. 10+2). */
  purchaseDealsEnabled?: boolean;
  /** Global preset units seeded on business creation or on demand. */
  defaultUnits?: DefaultUnitPreset[];
  /** Global preset categories (with GST/HSN notes) seeded on business creation or on demand. */
  defaultCategories?: DefaultCategoryPreset[];
  /** Global preset brands seeded on business creation or on demand. */
  defaultBrands?: DefaultBrandPreset[];
  /** Global starter products (with barcodes) seeded on business creation or on demand. */
  defaultProducts?: DefaultProductPreset[];
}

export const BUSINESS_TYPES: BusinessTypeDefinition[] = [
  {
    slug: "retail",
    label: "Retail",
    description: "Point-of-sale retail store.",
    highlights: ["POS", "Barcode", "GST"],
    defaultUnits: [
      { name: "Piece", code: "pcs" },
      { name: "Pack", code: "pack" },
      { name: "Box", code: "box" },
      { name: "Kilogram", code: "kg" },
      { name: "Litre", code: "ltr" },
    ],
    defaultCategories: [
      { name: "General Merchandise", description: "Standard retail goods (18% GST)" },
      { name: "FMCG & Packaged Foods", description: "HSN 2106 · 5% / 18% GST" },
      { name: "Beverages & Snacks", description: "HSN 2202 / 1905 · 5% / 18% GST" },
    ],
    productAttributes: [
      { key: "barcode", label: "Barcode / SKU", type: "text", group: "identity" },
      { key: "mrp", label: "MRP", type: "number", group: "pricing" },
      { key: "gst", label: "GST Rate", type: "number", group: "compliance" },
      { key: "hsn", label: "HSN Code", type: "text", group: "compliance" },
      { key: "unit", label: "Unit", type: "select", options: ["pcs", "kg", "g", "ltr", "box", "dozen", "pack"], group: "identity" },
    ],
  },
  {
    slug: "wholesale",
    label: "Wholesale",
    description: "Bulk distribution and wholesale supply.",
    highlights: ["Purchase", "Stock Transfers", "GST"],
    purchaseDealsEnabled: true,
    productAttributes: [
      { key: "barcode", label: "Barcode / SKU", type: "text", group: "identity" },
      { key: "gst", label: "GST Rate", type: "number", group: "compliance" },
      { key: "hsn", label: "HSN Code", type: "text", group: "compliance" },
      { key: "unit", label: "Unit", type: "select", options: ["pcs", "kg", "g", "ltr", "box", "dozen", "pack", "ton"], group: "identity" },
    ],
  },
  {
    slug: "pharmacy",
    label: "Pharmacy",
    description: "Pharmacy and medicine retail.",
    highlights: ["Batch", "Expiry", "MRP"],
    purchaseDealsEnabled: true,
    defaultUnits: [
      { name: "Tablet", code: "tab" },
      { name: "Capsule", code: "cap" },
      { name: "Strip", code: "strip" },
      { name: "Box", code: "box" },
      { name: "Bottle", code: "btl" },
      { name: "Vial", code: "vial" },
      { name: "Tube", code: "tube" },
      { name: "Sachet", code: "sach" },
      { name: "Packet", code: "pkt" },
      { name: "Piece", code: "pcs" },
    ],
    defaultCategories: [
      { name: "Tablets & Capsules (5% GST)", description: "HSN 3004 · 5% GST (Allopathic oral formulations)" },
      { name: "Syrups & Suspensions (5% GST)", description: "HSN 3004 · 5% GST (Liquid oral formulations)" },
      { name: "Injections & IV Fluids (5% GST)", description: "HSN 3004 · 5% GST (Parenteral formulations)" },
      { name: "Life-Saving Drugs (0% GST)", description: "HSN 3004 · 0% / Nil GST (Exempted critical & rare-disease drugs)" },
      { name: "Ointments, Creams & Drops (5% GST)", description: "HSN 3004 · 5% GST (Topical, ophthalmic & ENT)" },
      { name: "Surgical & Medical Consumables (5% GST)", description: "HSN 3005 / 9018 · 5% GST (Bandages, syringes, diagnostic kits)" },
      { name: "Ayurvedic & AYUSH Medicines (5% GST)", description: "HSN 3003 / 3004 · 5% GST (AYUSH formulations)" },
      { name: "OTC & Health Supplements (5% / 18% GST)", description: "HSN 3004 (5% GST) / HSN 2106 (18% GST)" },
      { name: "Cosmetics & Personal Care (18% GST)", description: "HSN 3304 · 18% GST (Skincare, haircare, toiletries)" },
      { name: "Baby Care & Nutrition (5% / 18% GST)", description: "HSN 1901 / 9619 · 5% / 18% GST" },
    ],
    defaultBrands: [
      { name: "Cipla", description: "Pharmaceuticals & respiratory care" },
      { name: "Sun Pharma", description: "Specialty & chronic medicines" },
      { name: "Mankind Pharma", description: "Acute, OTC & wellness formulations" },
      { name: "Alkem Laboratories", description: "Anti-infectives, gastro & pain care" },
      { name: "Abbott", description: "Nutrition, diabetes & gastro care" },
      { name: "Dr. Reddy's", description: "Generics & dermatology" },
      { name: "Lupin", description: "Cardiology, diabetes & asthma" },
      { name: "Zydus Lifesciences", description: "General pharmaceuticals & vaccines" },
      { name: "Torrent Pharma", description: "Cardiovascular & CNS medicines" },
      { name: "GSK", description: "Vaccines, respiratory & OTC" },
      { name: "Pfizer", description: "Specialty & hospital medicines" },
      { name: "Himalaya Wellness", description: "Herbal & personal care" },
    ],
    defaultProducts: [
      {
        name: "Dolo 650 Tablet",
        sku: "MED-DOLO650",
        barcode: "8901234560013",
        unit: "tab",
        packUnit: "strip",
        unitsPerPack: 15,
        hsn: "3004",
        gstRate: 5,
        purchasePrice: 24,
        salePrice: 2.2,
        mrp: 33,
        categoryName: "Tablets & Capsules (5% GST)",
        brandName: "Cipla",
        attributes: { manufacturer: "Micro Labs", schedule: "OTC" },
      },
      {
        name: "Azithral 500 Tablet",
        sku: "MED-AZI500",
        barcode: "8901234560020",
        unit: "tab",
        packUnit: "strip",
        unitsPerPack: 5,
        hsn: "3004",
        gstRate: 5,
        purchasePrice: 92,
        salePrice: 24,
        mrp: 120,
        categoryName: "Tablets & Capsules (5% GST)",
        brandName: "Alkem Laboratories",
        attributes: { manufacturer: "Alembic", schedule: "H" },
      },
      {
        name: "Pan-D Capsule",
        sku: "MED-PAND",
        barcode: "8901234560037",
        unit: "cap",
        packUnit: "strip",
        unitsPerPack: 15,
        hsn: "3004",
        gstRate: 5,
        purchasePrice: 145,
        salePrice: 13.5,
        mrp: 204,
        categoryName: "Tablets & Capsules (5% GST)",
        brandName: "Alkem Laboratories",
        attributes: { manufacturer: "Alkem Laboratories", schedule: "H" },
      },
      {
        name: "Augmentin 625 Duo Tablet",
        sku: "MED-AUG625",
        barcode: "8901234560044",
        unit: "tab",
        packUnit: "strip",
        unitsPerPack: 10,
        hsn: "3004",
        gstRate: 5,
        purchasePrice: 165,
        salePrice: 22,
        mrp: 223,
        categoryName: "Tablets & Capsules (5% GST)",
        brandName: "GSK",
        attributes: { manufacturer: "GSK", schedule: "H" },
      },
      {
        name: "Benadryl Cough Syrup 150ml",
        sku: "MED-BEN150",
        barcode: "8901234560051",
        unit: "btl",
        packUnit: null,
        unitsPerPack: 1,
        hsn: "3004",
        gstRate: 5,
        purchasePrice: 98,
        salePrice: 132,
        mrp: 132,
        categoryName: "Syrups & Suspensions (5% GST)",
        brandName: "Abbott",
        attributes: { manufacturer: "JNTL", schedule: "OTC" },
      },
    ],
    productAttributes: [
      { key: "batch", label: "Batch No.", type: "text", group: "sourcing" },
      { key: "expiry", label: "Expiry Date", type: "date", group: "stock" },
      { key: "mrp", label: "MRP", type: "number", group: "pricing" },
      { key: "manufacturer", label: "Manufacturer", type: "text", group: "sourcing" },
      { key: "schedule", label: "Drug Schedule", type: "select", options: ["H", "H1", "G", "OTC", "X"], group: "compliance" },
      { key: "gst", label: "GST Rate", type: "number", group: "compliance" },
      { key: "hsn", label: "HSN Code", type: "text", group: "compliance" },
    ],
  },
  {
    slug: "garments",
    label: "Garments",
    description: "Apparel, fashion and textile retail.",
    highlights: ["Size", "Color", "Variants"],
    productAttributes: [
      { key: "size", label: "Size", type: "select", options: ["XS", "S", "M", "L", "XL", "XXL", "3XL", "Free Size"], group: "variation" },
      { key: "color", label: "Color", type: "text", group: "variation" },
      { key: "fabric", label: "Fabric", type: "text", group: "sourcing" },
      { key: "variant", label: "Variant", type: "text", group: "variation" },
      { key: "hsn", label: "HSN Code", type: "text", group: "compliance" },
    ],
  },
  {
    slug: "hardware",
    label: "Hardware",
    description: "Hardware, tools and building materials.",
    highlights: ["Stock", "Unit", "Purchase"],
    productAttributes: [
      { key: "barcode", label: "Barcode / SKU", type: "text", group: "identity" },
      { key: "unit", label: "Unit", type: "select", options: ["pcs", "kg", "g", "ltr", "box", "pack", "m", "ft", "dozen"], group: "identity" },
      { key: "hsn", label: "HSN Code", type: "text", group: "compliance" },
    ],
  },
  {
    slug: "electronics",
    label: "Electronics",
    description: "Electronics, gadgets and appliances.",
    highlights: ["Model", "Serial", "Warranty"],
    productAttributes: [
      { key: "model", label: "Model", type: "text", group: "identity" },
      { key: "serial", label: "Serial Number", type: "text", group: "stock" },
      { key: "warranty", label: "Warranty (months)", type: "number", group: "sourcing" },
      { key: "brand", label: "Brand", type: "text", group: "identity" },
      { key: "hsn", label: "HSN Code", type: "text", group: "compliance" },
    ],
  },
  {
    slug: "restaurant",
    label: "Restaurant",
    description: "Restaurant, cafe and food service.",
    highlights: ["Recipe", "Ingredients", "Unit"],
    productAttributes: [
      { key: "recipe", label: "Recipe", type: "text", group: "sourcing" },
      { key: "ingredients", label: "Ingredients", type: "text", group: "sourcing" },
      { key: "unit", label: "Unit", type: "select", options: ["pcs", "kg", "g", "ltr", "ml", "serving", "plate", "bowl"], group: "identity" },
      { key: "fssai", label: "FSSAI Licence", type: "text", group: "compliance" },
    ],
  },
  {
    slug: "distributor",
    label: "Distributor",
    description: "Distribution and logistics driven business.",
    highlights: ["Purchase", "Stock Transfers", "Customers"],
    purchaseDealsEnabled: true,
    productAttributes: [
      { key: "barcode", label: "Barcode / SKU", type: "text", group: "identity" },
      { key: "gst", label: "GST Rate", type: "number", group: "compliance" },
      { key: "hsn", label: "HSN Code", type: "text", group: "compliance" },
      { key: "unit", label: "Unit", type: "select", options: ["pcs", "kg", "box", "pack", "case", "ton"], group: "identity" },
    ],
  },
  {
    slug: "custom",
    label: "Custom",
    description: "A business with custom requirements.",
    highlights: ["Custom attributes"],
    productAttributes: [],
  },
];

export const BUSINESS_TYPE_BY_SLUG: Record<string, BusinessTypeDefinition> =
  Object.fromEntries(BUSINESS_TYPES.map((type) => [type.slug, type]));

export function getBusinessType(slug: string | null | undefined): BusinessTypeDefinition {
  if (!slug) return BUSINESS_TYPE_BY_SLUG["retail"];
  return BUSINESS_TYPE_BY_SLUG[slug] ?? BUSINESS_TYPE_BY_SLUG["custom"];
}

export function getProductAttributesForType(
  slug: string | null | undefined
): ProductAttributeDefinition[] {
  return getBusinessType(slug).productAttributes;
}

const PRODUCT_FORM_DEDUPED_KEYS = new Set(["mrp", "gst", "hsn", "unit", "barcode"]);

export function getProductFormAttributesForType(
  slug: string | null | undefined
): ProductAttributeDefinition[] {
  return getProductAttributesForType(slug).filter(
    (attribute) => !PRODUCT_FORM_DEDUPED_KEYS.has(attribute.key)
  );
}

/** Batch/expiry UI is driven by attribute registry, not business-type string checks. */
export function businessTracksBatches(slug: string | null | undefined): boolean {
  return getProductAttributesForType(slug).some(
    (attribute) => attribute.key === "batch" || attribute.key === "expiry"
  );
}

export function businessShowsMrp(slug: string | null | undefined): boolean {
  return (
    businessTracksBatches(slug) ||
    getProductAttributesForType(slug).some((attribute) => attribute.key === "mrp")
  );
}

/** Purchase deal / free-qty UI is driven by the business-type registry. */
export function businessSupportsPurchaseDeals(slug: string | null | undefined): boolean {
  return getBusinessType(slug).purchaseDealsEnabled === true;
}

/** Returns global preset units, GST-aligned categories, and brands for a business type. */
export function getBusinessTypeDefaults(slug: string | null | undefined): {
  units: DefaultUnitPreset[];
  categories: DefaultCategoryPreset[];
  brands: DefaultBrandPreset[];
  products: DefaultProductPreset[];
} {
  const def = getBusinessType(slug);
  return {
    units: def.defaultUnits ?? [],
    categories: def.defaultCategories ?? [],
    brands: def.defaultBrands ?? [],
    products: def.defaultProducts ?? [],
  };
}

export const CURRENCIES = [
  { code: "INR", label: "Indian Rupee (₹)", symbol: "₹", locale: "en-IN" },
  { code: "USD", label: "US Dollar ($)", symbol: "$", locale: "en-US" },
  { code: "EUR", label: "Euro (€)", symbol: "€", locale: "de-DE" },
  { code: "GBP", label: "British Pound (£)", symbol: "£", locale: "en-GB" },
  { code: "AED", label: "UAE Dirham (د.إ)", symbol: "د.إ", locale: "ar-AE" },
  { code: "SAR", label: "Saudi Riyal (ر.س)", symbol: "ر.س", locale: "ar-SA" },
  { code: "PKR", label: "Pakistani Rupee (₨)", symbol: "₨", locale: "en-PK" },
  { code: "BDT", label: "Bangladeshi Taka (৳)", symbol: "৳", locale: "bn-BD" },
  { code: "LKR", label: "Sri Lankan Rupee (Rs)", symbol: "Rs", locale: "en-LK" },
  { code: "NPR", label: "Nepalese Rupee (Rs)", symbol: "Rs", locale: "ne-NP" },
  { code: "MMK", label: "Myanmar Kyat (K)", symbol: "K", locale: "my-MM" },
  { code: "SGD", label: "Singapore Dollar ($)", symbol: "$", locale: "en-SG" },
] as const;

export const COUNTRIES = [
  "India",
  "United States",
  "United Kingdom",
  "United Arab Emirates",
  "Saudi Arabia",
  "Pakistan",
  "Bangladesh",
  "Sri Lanka",
  "Nepal",
  "Myanmar",
  "Singapore",
  "Malaysia",
] as const;

export const DEFAULT_FINANCIAL_YEAR = "01-04";
export const DEFAULT_INVOICE_PREFIX = "INV";
export const DEFAULT_INVOICE_START_NUMBER = 1001;
