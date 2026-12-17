"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, ScanLine, Trash2 } from "lucide-react";
import { useSession } from "@/components/providers/session-provider";
import { getClientServices } from "@/services";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ExpiryDateInput } from "@/components/ui/expiry-date-input";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/ui/field";
import { Combobox } from "@/components/ui/combobox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LoadingState } from "@/components/states/loading-state";
import { ErrorState } from "@/components/states/error-state";
import { useToast } from "@/components/ui/toast";
import { normalizeError } from "@/lib/errors";
import { cn, formatCurrency } from "@/lib/utils";
import { businessShowsMrp, businessTracksBatches } from "@/config/business-types";
import {
  convertLine,
  defaultPurchaseUnitKind,
  packagingFromProduct,
  purchaseUnitOptions,
  rateBasisOptions,
  resolvePurchaseUnitKind,
  resolveRateBasis,
  type RateBasis,
  type UnitKind,
} from "@/lib/packaging";
import type { ProductWithStock } from "@/types/domain";

interface OpeningRow {
  key: string;
  productId: string;
  batchNo: string;
  expiryDate: string;
  mrp: string;
  unitKind: UnitKind;
  rateBasis: RateBasis;
  quantity: number;
  ptr: number;
}

const controlClass = "h-11";

function newRowKey() {
  return `open-${Math.random().toString(36).slice(2, 10)}`;
}

export default function OpeningStockPage() {
  const router = useRouter();
  const { user, business } = useSession();
  const queryClient = useQueryClient();
  const { success: toastSuccess, error: toastError } = useToast();

  const [warehouseId, setWarehouseId] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [selectedProductId, setSelectedProductId] = React.useState("");
  const [barcodeQuery, setBarcodeQuery] = React.useState("");
  const [rows, setRows] = React.useState<OpeningRow[]>([]);
  const [saving, setSaving] = React.useState(false);

  const { data: products, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["products-with-stock", business?.id],
    queryFn: async () => {
      if (!business) throw new Error("No active business.");
      return getClientServices().products.listProductsWithStock(business.id);
    },
    enabled: Boolean(business),
  });

  const { data: warehouses } = useQuery({
    queryKey: ["warehouses", business?.id],
    queryFn: async () => {
      if (!business) throw new Error("No active business.");
      return getClientServices().inventory.listWarehouses(business.id);
    },
    enabled: Boolean(business),
  });

  const tracksBatches = businessTracksBatches(business?.type);
  const showsMrp = businessShowsMrp(business?.type);
  const currency = business?.currency ?? "INR";

  const productById = React.useMemo(() => {
    const map = new Map<string, ProductWithStock>();
    for (const product of products ?? []) map.set(product.id, product);
    return map;
  }, [products]);

  const productOptions = React.useMemo(
    () =>
      (products ?? [])
        .filter((item) => item.isActive && item.trackInventory)
        .map((item) => ({
          value: item.id,
          label: item.name,
          description: [item.sku, item.barcode, `Stock: ${item.stockQuantity} ${item.unit}`]
            .filter(Boolean)
            .join(" · "),
        })),
    [products]
  );

  const buildRow = (product: ProductWithStock): OpeningRow => {
    const packaging = packagingFromProduct(product);
    const unitKind = defaultPurchaseUnitKind(packaging);
    return {
      key: newRowKey(),
      productId: product.id,
      batchNo: "",
      expiryDate: "",
      mrp: product.mrp != null ? String(product.mrp) : "",
      unitKind,
      rateBasis: unitKind === "pack" ? "pack" : "base",
      quantity: 1,
      ptr: product.purchasePrice,
    };
  };

  const addSelectedRow = () => {
    if (!selectedProductId) return;
    const product = productById.get(selectedProductId);
    if (!product) return;
    setRows((current) => [...current, buildRow(product)]);
    setSelectedProductId("");
  };

  const addByCode = () => {
    const q = barcodeQuery.trim().toLowerCase();
    if (!q) return;
    const product = (products ?? []).find(
      (item) =>
        item.barcode?.toLowerCase() === q ||
        item.sku?.toLowerCase() === q ||
        item.name.toLowerCase() === q
    );
    if (!product) {
      toastError("Product not found", "No product matches that SKU or barcode.");
      return;
    }
    setRows((current) => [...current, buildRow(product)]);
    setBarcodeQuery("");
  };

  const updateRow = (key: string, patch: Partial<OpeningRow>) => {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const removeRow = (key: string) => {
    setRows((current) => current.filter((row) => row.key !== key));
  };

  const rowValues = React.useMemo(
    () =>
      rows.map((row) => {
        const product = productById.get(row.productId);
        const packaging = packagingFromProduct(product ?? { unit: "pcs" });
        const converted = convertLine({
          quantity: row.quantity,
          unitKind: row.unitKind,
          rateBasis: row.rateBasis,
          unitPrice: row.ptr,
          packaging,
          mode: "purchase",
        });
        return {
          baseQuantity: converted.baseQuantity,
          lineValue: converted.lineAmount,
          unitLabel: packaging.unit,
        };
      }),
    [rows, productById]
  );

  const totalStockValue = rowValues.reduce((sum, item) => sum + item.lineValue, 0);

  const handleSubmit = async () => {
    if (!business || !user) return;
    if (rows.length === 0) {
      toastError("No items", "Add at least one product to record opening stock.");
      return;
    }
    for (const row of rows) {
      if (!Number.isFinite(row.quantity) || row.quantity <= 0) {
        toastError("Invalid quantity", "Every row needs a positive opening quantity.");
        return;
      }
      if (tracksBatches && !row.batchNo.trim()) {
        const name = productById.get(row.productId)?.name ?? "Product";
        toastError("Batch required", `Enter a batch number for ${name}.`);
        return;
      }
    }
    setSaving(true);
    try {
      const services = getClientServices();
      await services.inventory.recordOpeningStockBatch(
        business.id,
        user.id,
        rows.map((row) => ({
          productId: row.productId,
          batchNo: row.batchNo.trim() || null,
          expiryDate: row.expiryDate || null,
          mrp: row.mrp === "" ? null : Number(row.mrp),
          unitKind: row.unitKind,
          rateBasis: row.rateBasis,
          quantity: row.quantity,
          costPrice: Math.max(0, Number(row.ptr) || 0),
          warehouseId: warehouseId || null,
          notes: notes.trim() || null,
        }))
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["products-with-stock"] }),
        queryClient.invalidateQueries({ queryKey: ["stock-balances"] }),
        queryClient.invalidateQueries({ queryKey: ["stock-movements"] }),
        queryClient.invalidateQueries({ queryKey: ["stock-valuation"] }),
        queryClient.invalidateQueries({ queryKey: ["product-batches"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] }),
      ]);
      toastSuccess(
        "Opening stock recorded",
        `${rows.length} opening stock entry(ies) added to inventory.`
      );
      router.push("/inventory/stock");
    } catch (err) {
      toastError("Could not record opening stock", normalizeError(err).userMessage);
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) return <LoadingState label="Loading products…" />;
  if (isError) {
    return (
      <ErrorState
        error={normalizeError(error).userMessage}
        onRetry={() => refetch()}
        title="Could not load products"
      />
    );
  }

  return (
    <div>
      <PageHeader
        title="Opening stock entry"
        description="Enter existing on-hand stock with batch, expiry, PTR (purchase rate), and MRP."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/inventory/stock">
              <Button variant="outline">
                <ArrowLeft className="size-4" />
                Back to stock
              </Button>
            </Link>
            <Button onClick={handleSubmit} disabled={saving || rows.length === 0}>
              {saving ? "Posting…" : `Post opening stock (${rows.length})`}
            </Button>
          </div>
        }
      />

      <div className="space-y-4 p-6">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Opening stock settings</CardTitle>
            <CardDescription>
              Choose the destination warehouse and optional remarks for this opening stock batch.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <Field label="Warehouse" htmlFor="opening-warehouse">
              <Select
                id="opening-warehouse"
                value={warehouseId}
                onChange={(event) => setWarehouseId(event.target.value)}
                className={controlClass}
              >
                <option value="">Default / Unassigned</option>
                {(warehouses ?? [])
                  .filter((w) => w.isActive)
                  .map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {warehouse.name}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Notes / Reference" htmlFor="opening-notes">
              <Input
                id="opening-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="e.g. Initial store takeover stock"
                className={controlClass}
              />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Opening stock items</CardTitle>
                <CardDescription>
                  Search by product name or scan barcode/SKU. Batch, expiry, PTR, and MRP are saved directly to batch stock.
                </CardDescription>
              </div>
              <p className="text-sm font-medium tabular-nums">
                Total value: {formatCurrency(totalStockValue, currency)}
              </p>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="flex gap-2">
                <Combobox
                  options={productOptions}
                  value={selectedProductId || null}
                  onValueChange={(value) => setSelectedProductId(value ?? "")}
                  placeholder="Search medicine / product…"
                  emptyText="No active inventory products."
                  className="flex-1"
                  triggerClassName={controlClass}
                />
                <Button variant="outline" className={controlClass} onClick={addSelectedRow} disabled={!selectedProductId}>
                  <Plus className="size-4" />
                  Add
                </Button>
              </div>
              <div className="flex gap-2">
                <Input
                  value={barcodeQuery}
                  onChange={(event) => setBarcodeQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addByCode();
                    }
                  }}
                  placeholder="Scan or type barcode / SKU"
                  className={controlClass}
                />
                <Button variant="outline" className={controlClass} onClick={addByCode} disabled={!barcodeQuery.trim()}>
                  <ScanLine className="size-4" />
                  Scan
                </Button>
              </div>
            </div>

            {rows.length === 0 ? (
              <p className="rounded-md border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
                Add products above to enter opening stock with batch, expiry, PTR, and MRP.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-md border border-border">
                <Table className="min-w-[1160px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10">#</TableHead>
                      <TableHead className="min-w-[220px]">Product</TableHead>
                      {tracksBatches ? <TableHead className="min-w-[120px]">Batch No.</TableHead> : null}
                      {tracksBatches ? <TableHead className="min-w-[132px]">Expiry Date</TableHead> : null}
                      {showsMrp ? <TableHead className="min-w-[110px] text-right">MRP</TableHead> : null}
                      <TableHead className="min-w-[110px]">Unit / Pack</TableHead>
                      <TableHead className="min-w-[110px]">Rate basis</TableHead>
                      <TableHead className="min-w-[96px] text-right">Qty</TableHead>
                      <TableHead className="min-w-[120px] text-right">PTR (Rate)</TableHead>
                      <TableHead className="min-w-[120px] text-right">Stock Value</TableHead>
                      <TableHead className="w-12" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row, index) => {
                      const product = productById.get(row.productId);
                      const packaging = packagingFromProduct(product ?? { unit: "pcs" });
                      const unitOptions = purchaseUnitOptions(packaging);
                      const basisOptions = rateBasisOptions(packaging);
                      const computed = rowValues[index];
                      return (
                        <TableRow key={row.key}>
                          <TableCell className="py-3 text-xs text-muted-foreground tabular-nums">
                            {index + 1}
                          </TableCell>
                          <TableCell className="py-3">
                            <p className="font-medium text-foreground">{product?.name ?? "Product"}</p>
                            {packaging.packUnit && packaging.unitsPerPack > 1 ? (
                              <p className="text-xs text-muted-foreground">
                                1 {packaging.packUnit} = {packaging.unitsPerPack} {packaging.unit}
                              </p>
                            ) : null}
                          </TableCell>
                          {tracksBatches ? (
                            <TableCell className="py-3">
                              <Input
                                value={row.batchNo}
                                onChange={(event) => updateRow(row.key, { batchNo: event.target.value })}
                                placeholder="Batch #"
                                className={cn(controlClass, "min-w-[110px] px-3")}
                              />
                            </TableCell>
                          ) : null}
                          {tracksBatches ? (
                            <TableCell className="py-3">
                              <ExpiryDateInput
                                value={row.expiryDate}
                                onChange={(isoDate) => updateRow(row.key, { expiryDate: isoDate })}
                                className={cn(controlClass, "min-w-[104px] px-3")}
                              />
                            </TableCell>
                          ) : null}
                          {showsMrp ? (
                            <TableCell className="py-3">
                              <Input
                                type="number"
                                min={0}
                                step="0.01"
                                value={row.mrp}
                                onChange={(event) => updateRow(row.key, { mrp: event.target.value })}
                                className={cn(controlClass, "min-w-[100px] px-3 text-right tabular-nums")}
                              />
                            </TableCell>
                          ) : null}
                          <TableCell className="py-3">
                            {unitOptions.length <= 1 ? (
                              <p className="text-sm">{unitOptions[0]?.code ?? packaging.unit}</p>
                            ) : (
                              <Select
                                value={resolvePurchaseUnitKind(row.unitKind, packaging)}
                                onChange={(event) =>
                                  updateRow(row.key, { unitKind: event.target.value as UnitKind })
                                }
                                className={cn(controlClass, "min-w-[100px] px-3")}
                              >
                                {unitOptions.map((option) => (
                                  <option key={option.kind} value={option.kind}>
                                    {option.code}
                                  </option>
                                ))}
                              </Select>
                            )}
                          </TableCell>
                          <TableCell className="py-3">
                            {basisOptions.length <= 1 ? (
                              <p className="text-sm">{basisOptions[0]?.label ?? `Per ${packaging.unit}`}</p>
                            ) : (
                              <Select
                                value={resolveRateBasis(row.rateBasis, packaging, row.unitKind)}
                                onChange={(event) =>
                                  updateRow(row.key, { rateBasis: event.target.value as RateBasis })
                                }
                                className={cn(controlClass, "min-w-[105px] px-3")}
                              >
                                {basisOptions.map((option) => (
                                  <option key={option.basis} value={option.basis}>
                                    {option.label}
                                  </option>
                                ))}
                              </Select>
                            )}
                          </TableCell>
                          <TableCell className="py-3">
                            <Input
                              type="number"
                              step="any"
                              min={0}
                              value={row.quantity}
                              onChange={(event) =>
                                updateRow(row.key, { quantity: Math.max(0, Number(event.target.value) || 0) })
                              }
                              className={cn(controlClass, "min-w-[88px] px-3 text-right tabular-nums")}
                            />
                            {computed && row.unitKind === "pack" && packaging.unitsPerPack > 1 ? (
                              <p className="mt-1 text-[11px] text-muted-foreground text-right tabular-nums">
                                = {computed.baseQuantity} {computed.unitLabel}
                              </p>
                            ) : null}
                          </TableCell>
                          <TableCell className="py-3">
                            <Input
                              type="number"
                              step="0.01"
                              min={0}
                              value={row.ptr}
                              onChange={(event) =>
                                updateRow(row.key, { ptr: Math.max(0, Number(event.target.value) || 0) })
                              }
                              className={cn(controlClass, "min-w-[110px] px-3 text-right tabular-nums")}
                            />
                          </TableCell>
                          <TableCell className="py-3 text-right text-sm font-medium tabular-nums whitespace-nowrap">
                            {formatCurrency(computed?.lineValue ?? 0, currency)}
                          </TableCell>
                          <TableCell className="py-3 text-right">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => removeRow(row.key)}
                              aria-label={`Remove ${product?.name ?? "product"}`}
                              className="text-destructive hover:text-destructive"
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
