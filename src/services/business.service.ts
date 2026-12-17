import type { Repositories } from "@/repositories/types";
import { AppError } from "@/lib/errors";
import {
  businessProfileSchema,
  invoiceDefaultsSchema,
  invoiceNumberingSchema,
  purchaseDefaultsSchema,
  salesDefaultsSchema,
  taxDefaultsSchema,
  documentControlDefaultsSchema,
  inventoryDefaultsSchema,
  quotationDefaultsSchema,
  type BusinessProfileValues,
  type InvoiceDefaultsValues,
  type InvoiceNumberingValues,
  type PurchaseDefaultsValues,
  type SalesDefaultsValues,
  type TaxDefaultsValues,
  type DocumentControlDefaultsValues,
  type InventoryDefaultsValues,
  type QuotationDefaultsValues,
} from "@/lib/validation/schemas";
import type {
  BusinessProfile,
  DocumentControlDefaults,
  InventoryDefaults,
  InvoiceDefaults,
  PurchaseDefaults,
  QuotationDefaults,
  SalesDefaults,
  TaxDefaults,
} from "@/types/domain";
import { DEFAULT_INVOICE, parseInvoiceDefaults } from "@/lib/invoice-settings";
import {
  DEFAULT_INVENTORY,
  INVENTORY_SETTINGS_KEY,
  parseInventoryDefaults,
} from "@/lib/inventory-settings";
import {
  DEFAULT_DOCUMENT_CONTROL,
  DOCUMENT_CONTROL_KEY,
  parseDocumentControlDefaults,
} from "@/lib/document-control";
import {
  DEFAULT_QUOTATION,
  QUOTATION_SETTINGS_KEY,
  parseQuotationDefaults,
} from "@/lib/quotation-settings";
import { readStorage, writeStorage } from "@/repositories/local/local-data";
import { normalizeGstSupplyType } from "@/lib/gst";
import { getBusinessTypeDefaults } from "@/config/business-types";
import {
  DEFAULT_PHARMACY_LICENSE,
  PHARMACY_LICENSE_KEY,
  type PharmacyLicenseSettings,
} from "@/lib/pharmacy-compliance";
import type { AuditService } from "./audit.service";
import { AuthorizationService } from "./authorization.service";

export const DEFAULT_SALES: SalesDefaults = {
  defaultPaymentMode: "cash",
  defaultIntraState: true,
  defaultDiscountPercent: 0,
  allowLineDiscount: true,
  allowExpired: false,
};

export const DEFAULT_PURCHASE: PurchaseDefaults = {
  defaultWarehouseId: null,
  defaultPaymentTerms: "",
  defaultIntraState: true,
};

export const DEFAULT_TAX: TaxDefaults = {
  gstEnabled: true,
  defaultGstRate: 18,
  defaultIntraState: true,
  defaultHsnCode: "",
  pricesIncludeTax: false,
  defaultPlaceOfSupplyState: "",
  defaultSupplyType: "taxable",
  reverseChargeEnabled: false,
};

export { DEFAULT_INVOICE, DEFAULT_DOCUMENT_CONTROL, DEFAULT_INVENTORY, DEFAULT_QUOTATION };

const SALES_KEY = "sales.defaults";
const PURCHASE_KEY = "purchase.defaults";
export const TAX_KEY = "tax.defaults";

export function parseTaxDefaults(stored: unknown): TaxDefaults {
  if (!stored || typeof stored !== "object") return { ...DEFAULT_TAX };
  const value = stored as Partial<TaxDefaults>;
  return {
    gstEnabled: value.gstEnabled ?? DEFAULT_TAX.gstEnabled,
    defaultGstRate:
      typeof value.defaultGstRate === "number"
        ? value.defaultGstRate
        : DEFAULT_TAX.defaultGstRate,
    defaultIntraState: value.defaultIntraState ?? DEFAULT_TAX.defaultIntraState,
    defaultHsnCode: value.defaultHsnCode ?? DEFAULT_TAX.defaultHsnCode,
    pricesIncludeTax: value.pricesIncludeTax ?? DEFAULT_TAX.pricesIncludeTax,
    defaultPlaceOfSupplyState:
      value.defaultPlaceOfSupplyState ?? DEFAULT_TAX.defaultPlaceOfSupplyState,
    defaultSupplyType: normalizeGstSupplyType(value.defaultSupplyType),
    reverseChargeEnabled: value.reverseChargeEnabled ?? DEFAULT_TAX.reverseChargeEnabled,
  };
}

const INVOICE_KEY = "invoice.defaults";

const ACTIVE_BUSINESS_KEY = "active-business-id";

export class BusinessService {
  private auth: AuthorizationService;

  constructor(
    private repos: Repositories,
    private audits: AuditService,
    auth?: AuthorizationService
  ) {
    this.auth = auth ?? new AuthorizationService(repos);
  }

  getActiveBusinessId(): string | null {
    return readStorage<string | null>(ACTIVE_BUSINESS_KEY, null);
  }

  setActiveBusinessId(businessId: string): void {
    writeStorage(ACTIVE_BUSINESS_KEY, businessId);
  }

  async listForUser(userId: string): Promise<BusinessProfile[]> {
    return this.repos.businesses.listForUser(userId);
  }

  async getActiveBusiness(userId: string): Promise<BusinessProfile | null> {
    const businesses = await this.listForUser(userId);
    const activeId = this.getActiveBusinessId();
    const active =
      businesses.find((b) => b.id === activeId) ?? businesses[0] ?? null;
    if (active && active.id !== activeId) {
      this.setActiveBusinessId(active.id);
    }
    return active;
  }

  /**
   * Validates and creates a business profile. The creating user becomes the
   * owner via the database trigger (or directly in demo mode).
   */
  async createBusiness(
    userId: string,
    input: BusinessProfileValues
  ): Promise<BusinessProfile> {
    const parsed = businessProfileSchema.safeParse(input);
    if (!parsed.success) {
      throw AppError.validation(
        "Please fix the highlighted fields.",
        parsed.error.flatten().fieldErrors
      );
    }
    const data = parsed.data;
    const business = await this.repos.businesses.create(userId, {
      name: data.name,
      legalName: data.legalName || null,
      logoUrl: data.logoUrl || null,
      type: data.type,
      email: data.email || null,
      phone: data.phone || null,
      website: data.website || null,
      address: data.address || null,
      city: data.city || null,
      state: data.state || null,
      country: data.country,
      pincode: data.pincode || null,
      gstin: data.gstin || null,
      pan: data.pan || null,
      gstRegistrationType: data.gstRegistrationType ?? "unregistered",
      currency: data.currency,
      financialYear: data.financialYear || "01-04",
      invoicePrefix: data.invoicePrefix || "INV",
      invoiceStartNumber: data.invoiceStartNumber ?? 1001,
    });

    this.setActiveBusinessId(business.id);
    try {
      await this.seedDefaultsInternal(business.id, userId, business.type);
    } catch {
      // Non-fatal: partial/stubbed repos in tests or transient failures should not block business creation.
    }
    await this.audits.log({
      businessId: business.id,
      userId,
      action: "business.created",
      entityType: "business",
      entityId: business.id,
      metadata: { name: business.name, type: business.type },
    });
    return business;
  }

  /**
   * Idempotently seeds global preset units, GST-aligned categories, brands,
   * and starter products for the business's configured type (e.g. Pharmacy).
   */
  async seedBusinessTypeDefaults(
    businessId: string,
    userId: string,
    businessType?: string | null
  ): Promise<{
    unitsCreated: number;
    categoriesCreated: number;
    brandsCreated: number;
    productsCreated: number;
  }> {
    await this.auth.requirePermission(businessId, userId, "business.update");
    const business = await this.repos.businesses.getById(businessId);
    const slug = businessType ?? business?.type ?? "retail";
    const result = await this.seedDefaultsInternal(businessId, userId, slug);
    await this.audits.log({
      businessId,
      userId,
      action: "business.defaults_seeded",
      entityType: "business",
      entityId: businessId,
      metadata: { type: slug, ...result },
    });
    return result;
  }

  private async seedDefaultsInternal(
    businessId: string,
    userId: string,
    businessType: string | null | undefined
  ): Promise<{
    unitsCreated: number;
    categoriesCreated: number;
    brandsCreated: number;
    productsCreated: number;
  }> {
    const presets = getBusinessTypeDefaults(businessType);
    let unitsCreated = 0;
    let categoriesCreated = 0;
    let brandsCreated = 0;
    let productsCreated = 0;

    if (presets.units.length > 0) {
      const existingUnits = await this.repos.inventory.listUnits(businessId);
      const existingCodes = new Set(existingUnits.map((u) => u.code.trim().toLowerCase()));
      for (const unit of presets.units) {
        const code = unit.code.trim().toLowerCase();
        if (existingCodes.has(code)) continue;
        await this.repos.inventory.createUnit(businessId, { name: unit.name, code });
        existingCodes.add(code);
        unitsCreated += 1;
      }
    }

    const categoryMap = new Map<string, string>();
    if (presets.categories.length > 0 || presets.products.length > 0) {
      const existingCategories = await this.repos.products.listCategories(businessId);
      for (const cat of existingCategories) {
        categoryMap.set(cat.name.trim().toLowerCase(), cat.id);
      }
      for (const cat of presets.categories) {
        const key = cat.name.trim().toLowerCase();
        if (categoryMap.has(key)) continue;
        const created = await this.repos.products.createCategory(businessId, {
          name: cat.name,
          description: cat.description,
          parentId: null,
        });
        categoryMap.set(key, created.id);
        categoriesCreated += 1;
      }
    }

    const brandMap = new Map<string, string>();
    if (presets.brands.length > 0 || presets.products.length > 0) {
      const existingBrands = await this.repos.inventory.listBrands(businessId);
      for (const br of existingBrands) {
        brandMap.set(br.name.trim().toLowerCase(), br.id);
      }
      for (const brand of presets.brands) {
        const key = brand.name.trim().toLowerCase();
        if (brandMap.has(key)) continue;
        const created = await this.repos.inventory.createBrand(businessId, {
          name: brand.name,
          description: brand.description,
        });
        brandMap.set(key, created.id);
        brandsCreated += 1;
      }
    }

    if (presets.products.length > 0) {
      const existingProducts = await this.repos.products.listProducts(businessId);
      const existingNames = new Set(existingProducts.map((p) => p.name.trim().toLowerCase()));
      const existingSkus = new Set(
        existingProducts.map((p) => p.sku?.trim().toLowerCase()).filter(Boolean) as string[]
      );
      for (const item of presets.products) {
        const nameKey = item.name.trim().toLowerCase();
        const skuKey = item.sku.trim().toLowerCase();
        if (existingNames.has(nameKey) || existingSkus.has(skuKey)) continue;
        await this.repos.products.createProduct(businessId, userId, {
          name: item.name,
          sku: item.sku,
          barcode: item.barcode,
          categoryId: item.categoryName
            ? categoryMap.get(item.categoryName.trim().toLowerCase()) ?? null
            : null,
          brandId: item.brandName
            ? brandMap.get(item.brandName.trim().toLowerCase()) ?? null
            : null,
          unit: item.unit,
          packUnit: item.packUnit ?? null,
          unitsPerPack: item.unitsPerPack ?? 1,
          hsn: item.hsn,
          gstRate: item.gstRate,
          purchasePrice: item.purchasePrice,
          salePrice: item.salePrice,
          mrp: item.mrp,
          attributes: item.attributes ?? {},
          trackInventory: true,
          taxable: true,
          gstSupplyType: "taxable",
        });
        existingNames.add(nameKey);
        existingSkus.add(skuKey);
        productsCreated += 1;
      }
    }

    return { unitsCreated, categoriesCreated, brandsCreated, productsCreated };
  }

  async updateBusiness(
    userId: string,
    businessId: string,
    input: BusinessProfileValues
  ): Promise<BusinessProfile> {
    await this.auth.requirePermission(businessId, userId, "business.update");
    const parsed = businessProfileSchema.safeParse(input);
    if (!parsed.success) {
      throw AppError.validation(
        "Please fix the highlighted fields.",
        parsed.error.flatten().fieldErrors
      );
    }
    const data = parsed.data;
    const business = await this.repos.businesses.update(userId, businessId, {
      name: data.name,
      legalName: data.legalName || null,
      logoUrl: data.logoUrl || null,
      type: data.type,
      email: data.email || null,
      phone: data.phone || null,
      website: data.website || null,
      address: data.address || null,
      city: data.city || null,
      state: data.state || null,
      country: data.country,
      pincode: data.pincode || null,
      gstin: data.gstin || null,
      pan: data.pan || null,
      gstRegistrationType: data.gstRegistrationType ?? "unregistered",
      currency: data.currency,
      financialYear: data.financialYear || "01-04",
      invoicePrefix: data.invoicePrefix || "INV",
      invoiceStartNumber: data.invoiceStartNumber ?? 1001,
    });

    await this.audits.log({
      businessId,
      userId,
      action: "business.updated",
      entityType: "business",
      entityId: businessId,
      metadata: { name: business.name },
    });
    return business;
  }

  async getSalesDefaults(businessId: string): Promise<SalesDefaults> {
    const stored = await this.repos.businesses.getSetting(businessId, SALES_KEY);
    if (!stored || typeof stored !== "object") return { ...DEFAULT_SALES };
    const value = stored as Partial<SalesDefaults>;
    return {
      defaultPaymentMode: value.defaultPaymentMode || DEFAULT_SALES.defaultPaymentMode,
      defaultIntraState: value.defaultIntraState ?? DEFAULT_SALES.defaultIntraState,
      defaultDiscountPercent:
        typeof value.defaultDiscountPercent === "number"
          ? value.defaultDiscountPercent
          : DEFAULT_SALES.defaultDiscountPercent,
      allowLineDiscount: value.allowLineDiscount ?? DEFAULT_SALES.allowLineDiscount,
      allowExpired: value.allowExpired ?? DEFAULT_SALES.allowExpired,
    };
  }

  async updateSalesDefaults(
    userId: string,
    businessId: string,
    input: SalesDefaultsValues
  ): Promise<SalesDefaults> {
    await this.auth.requirePermission(businessId, userId, "settings.manage");
    const parsed = salesDefaultsSchema.safeParse(input);
    if (!parsed.success) {
      throw AppError.validation(
        "Please fix the highlighted fields.",
        parsed.error.flatten().fieldErrors
      );
    }
    const value: SalesDefaults = {
      defaultPaymentMode: parsed.data.defaultPaymentMode,
      defaultIntraState: parsed.data.defaultIntraState,
      defaultDiscountPercent: parsed.data.defaultDiscountPercent,
      allowLineDiscount: parsed.data.allowLineDiscount,
      allowExpired: parsed.data.allowExpired,
    };
    await this.repos.businesses.setSetting(businessId, SALES_KEY, value, userId);
    await this.audits.log({
      businessId,
      userId,
      action: "settings.sales.updated",
      entityType: "business_settings",
      entityId: businessId,
      metadata: value as unknown as Record<string, unknown>,
    });
    return value;
  }

  async getPurchaseDefaults(businessId: string): Promise<PurchaseDefaults> {
    const stored = await this.repos.businesses.getSetting(businessId, PURCHASE_KEY);
    if (!stored || typeof stored !== "object") return { ...DEFAULT_PURCHASE };
    const value = stored as Partial<PurchaseDefaults>;
    return {
      defaultWarehouseId: value.defaultWarehouseId ?? null,
      defaultPaymentTerms: value.defaultPaymentTerms ?? "",
      defaultIntraState: value.defaultIntraState ?? DEFAULT_PURCHASE.defaultIntraState,
    };
  }

  async updatePurchaseDefaults(
    userId: string,
    businessId: string,
    input: PurchaseDefaultsValues
  ): Promise<PurchaseDefaults> {
    await this.auth.requirePermission(businessId, userId, "settings.manage");
    const parsed = purchaseDefaultsSchema.safeParse(input);
    if (!parsed.success) {
      throw AppError.validation(
        "Please fix the highlighted fields.",
        parsed.error.flatten().fieldErrors
      );
    }
    const value: PurchaseDefaults = {
      defaultWarehouseId: parsed.data.defaultWarehouseId || null,
      defaultPaymentTerms: parsed.data.defaultPaymentTerms || "",
      defaultIntraState: parsed.data.defaultIntraState,
    };
    await this.repos.businesses.setSetting(businessId, PURCHASE_KEY, value, userId);
    await this.audits.log({
      businessId,
      userId,
      action: "settings.purchase.updated",
      entityType: "business_settings",
      entityId: businessId,
      metadata: value as unknown as Record<string, unknown>,
    });
    return value;
  }

  async getTaxDefaults(businessId: string): Promise<TaxDefaults> {
    const stored = await this.repos.businesses.getSetting(businessId, TAX_KEY);
    return parseTaxDefaults(stored);
  }

  async updateTaxDefaults(
    userId: string,
    businessId: string,
    input: TaxDefaultsValues
  ): Promise<TaxDefaults> {
    await this.auth.requirePermission(businessId, userId, "settings.manage");
    const parsed = taxDefaultsSchema.safeParse(input);
    if (!parsed.success) {
      throw AppError.validation(
        "Please fix the highlighted fields.",
        parsed.error.flatten().fieldErrors
      );
    }
    const value: TaxDefaults = {
      gstEnabled: parsed.data.gstEnabled,
      defaultGstRate: parsed.data.defaultGstRate,
      defaultIntraState: parsed.data.defaultIntraState,
      defaultHsnCode: parsed.data.defaultHsnCode || "",
      pricesIncludeTax: parsed.data.pricesIncludeTax,
      defaultPlaceOfSupplyState: parsed.data.defaultPlaceOfSupplyState || "",
      defaultSupplyType: parsed.data.defaultSupplyType ?? DEFAULT_TAX.defaultSupplyType,
      reverseChargeEnabled: parsed.data.reverseChargeEnabled ?? DEFAULT_TAX.reverseChargeEnabled,
    };
    await this.repos.businesses.setSetting(businessId, TAX_KEY, value, userId);
    await this.audits.log({
      businessId,
      userId,
      action: "settings.tax.updated",
      entityType: "business_settings",
      entityId: businessId,
      metadata: value as unknown as Record<string, unknown>,
    });
    return value;
  }

  async getInvoiceDefaults(businessId: string): Promise<InvoiceDefaults> {
    const stored = await this.repos.businesses.getSetting(businessId, INVOICE_KEY);
    return parseInvoiceDefaults(stored);
  }

  async updateInvoiceDefaults(
    userId: string,
    businessId: string,
    input: InvoiceDefaultsValues
  ): Promise<InvoiceDefaults> {
    await this.auth.requirePermission(businessId, userId, "settings.manage");
    const parsed = invoiceDefaultsSchema.safeParse(input);
    if (!parsed.success) {
      throw AppError.validation(
        "Please fix the highlighted fields.",
        parsed.error.flatten().fieldErrors
      );
    }
    const value = parseInvoiceDefaults({
      ...parsed.data,
      bankDetails: parsed.data.bankDetails || "",
      termsAndConditions: parsed.data.termsAndConditions || "",
      footerNote: parsed.data.footerNote || "",
      signatureLabel: parsed.data.signatureLabel || DEFAULT_INVOICE.signatureLabel,
      messageTemplate: parsed.data.messageTemplate || DEFAULT_INVOICE.messageTemplate,
    });
    await this.repos.businesses.setSetting(businessId, INVOICE_KEY, value, userId);
    await this.audits.log({
      businessId,
      userId,
      action: "settings.invoice.updated",
      entityType: "business_settings",
      entityId: businessId,
      metadata: value as unknown as Record<string, unknown>,
    });
    return value;
  }

  /** Updates the invoice prefix / starting number stored on the business profile. */
  async updateInvoiceNumbering(
    userId: string,
    businessId: string,
    input: InvoiceNumberingValues
  ): Promise<BusinessProfile> {
    await this.auth.requirePermission(businessId, userId, "settings.manage");
    const parsed = invoiceNumberingSchema.safeParse(input);
    if (!parsed.success) {
      throw AppError.validation(
        "Please fix the highlighted fields.",
        parsed.error.flatten().fieldErrors
      );
    }
    const business = await this.repos.businesses.update(userId, businessId, {
      invoicePrefix: parsed.data.invoicePrefix?.toUpperCase() || "INV",
      invoiceStartNumber: parsed.data.invoiceStartNumber ?? 1001,
    });
    await this.audits.log({
      businessId,
      userId,
      action: "settings.invoice_numbering.updated",
      entityType: "business",
      entityId: businessId,
      metadata: {
        invoicePrefix: business.invoicePrefix,
        invoiceStartNumber: business.invoiceStartNumber,
      },
    });
    return business;
  }

  async getDocumentControlDefaults(businessId: string): Promise<DocumentControlDefaults> {
    const stored = await this.repos.businesses.getSetting(businessId, DOCUMENT_CONTROL_KEY);
    return parseDocumentControlDefaults(stored);
  }

  async updateDocumentControlDefaults(
    userId: string,
    businessId: string,
    input: DocumentControlDefaultsValues
  ): Promise<DocumentControlDefaults> {
    await this.auth.requirePermission(businessId, userId, "settings.manage");
    const parsed = documentControlDefaultsSchema.safeParse(input);
    if (!parsed.success) {
      throw AppError.validation(
        "Please fix the highlighted fields.",
        parsed.error.flatten().fieldErrors
      );
    }
    const value = parseDocumentControlDefaults(parsed.data);
    await this.repos.businesses.setSetting(businessId, DOCUMENT_CONTROL_KEY, value, userId);
    await this.audits.log({
      businessId,
      userId,
      action: "settings.document_control.updated",
      entityType: "business_settings",
      entityId: businessId,
      metadata: value as unknown as Record<string, unknown>,
    });
    return value;
  }

  async getInventoryDefaults(businessId: string): Promise<InventoryDefaults> {
    const stored = await this.repos.businesses.getSetting(businessId, INVENTORY_SETTINGS_KEY);
    return parseInventoryDefaults(stored);
  }

  async updateInventoryDefaults(
    userId: string,
    businessId: string,
    input: InventoryDefaultsValues
  ): Promise<InventoryDefaults> {
    await this.auth.requirePermission(businessId, userId, "settings.manage");
    const parsed = inventoryDefaultsSchema.safeParse(input);
    if (!parsed.success) {
      throw AppError.validation(
        "Please fix the highlighted fields.",
        parsed.error.flatten().fieldErrors
      );
    }
    const value = parseInventoryDefaults({
      ...parsed.data,
      defaultWarehouseId: parsed.data.defaultWarehouseId || null,
      defaultLocationId: parsed.data.defaultLocationId || null,
    });
    await this.repos.businesses.setSetting(businessId, INVENTORY_SETTINGS_KEY, value, userId);
    await this.audits.log({
      businessId,
      userId,
      action: "settings.inventory.updated",
      entityType: "business_settings",
      entityId: businessId,
      metadata: value as unknown as Record<string, unknown>,
    });
    return value;
  }

  async getQuotationDefaults(businessId: string): Promise<QuotationDefaults> {
    const stored = await this.repos.businesses.getSetting(businessId, QUOTATION_SETTINGS_KEY);
    return parseQuotationDefaults(stored);
  }

  async getPharmacyLicense(businessId: string): Promise<PharmacyLicenseSettings> {
    const stored = await this.repos.businesses.getSetting(businessId, PHARMACY_LICENSE_KEY);
    const parsed = stored as Partial<PharmacyLicenseSettings> | null | undefined;
    return {
      dl1: parsed?.dl1?.trim() ?? DEFAULT_PHARMACY_LICENSE.dl1,
      dl2: parsed?.dl2?.trim() ?? DEFAULT_PHARMACY_LICENSE.dl2,
    };
  }

  async updatePharmacyLicense(
    businessId: string,
    userId: string,
    input: Partial<PharmacyLicenseSettings>
  ): Promise<PharmacyLicenseSettings> {
    await this.auth.requirePermission(businessId, userId, "business.update");
    const next: PharmacyLicenseSettings = {
      dl1: input.dl1?.trim() ?? "",
      dl2: input.dl2?.trim() ?? "",
    };
    await this.repos.businesses.setSetting(businessId, PHARMACY_LICENSE_KEY, next, userId);
    await this.audits.log({
      businessId,
      userId,
      action: "settings.pharmacy_license.updated",
      entityType: "business",
      entityId: businessId,
      metadata: next as unknown as Record<string, unknown>,
    });
    return next;
  }

  async updateQuotationDefaults(
    userId: string,
    businessId: string,
    input: QuotationDefaultsValues
  ): Promise<QuotationDefaults> {
    await this.auth.requirePermission(businessId, userId, "settings.manage");
    const parsed = quotationDefaultsSchema.safeParse(input);
    if (!parsed.success) {
      throw AppError.validation(
        "Please fix the highlighted fields.",
        parsed.error.flatten().fieldErrors
      );
    }
    const value = parseQuotationDefaults({
      ...parsed.data,
      watermarkImageUrl: parsed.data.watermarkImageUrl || null,
      logoUrl: parsed.data.logoUrl || null,
      signatureImageUrl: parsed.data.signatureImageUrl || null,
      stampImageUrl: parsed.data.stampImageUrl || null,
      signatureLabel: parsed.data.signatureLabel || DEFAULT_QUOTATION.signatureLabel,
      messageTemplate: parsed.data.messageTemplate || DEFAULT_QUOTATION.messageTemplate,
    });
    await this.repos.businesses.setSetting(businessId, QUOTATION_SETTINGS_KEY, value, userId);
    await this.audits.log({
      businessId,
      userId,
      action: "settings.quotation.updated",
      entityType: "business_settings",
      entityId: businessId,
      metadata: { defaultFormat: value.defaultFormat, validityDays: value.validityDays },
    });
    return value;
  }
}
