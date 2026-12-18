import type { CustomReportConfig, EnterpriseReportQuery } from "./enterprise-types";

const FAVORITES_PREFIX = "stockflow.report-favorites.";
const VIEWS_PREFIX = "stockflow.enterprise-views.";
const CUSTOM_PREFIX = "stockflow.custom-reports.";

export interface SavedEnterpriseView {
  id: string;
  name: string;
  reportKey: string;
  query: Partial<EnterpriseReportQuery>;
  visibleColumns?: string[];
  createdAt: string;
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

export function listFavoriteReports(businessId: string): string[] {
  const data = readJson<string[]>(`${FAVORITES_PREFIX}${businessId}`, []);
  return Array.isArray(data) ? data : [];
}

export function toggleFavoriteReport(businessId: string, reportKey: string): string[] {
  const current = listFavoriteReports(businessId);
  const next = current.includes(reportKey)
    ? current.filter((key) => key !== reportKey)
    : [reportKey, ...current];
  writeJson(`${FAVORITES_PREFIX}${businessId}`, next);
  return next;
}

export function listEnterpriseViews(businessId: string, reportKey?: string): SavedEnterpriseView[] {
  const views = readJson<SavedEnterpriseView[]>(`${VIEWS_PREFIX}${businessId}`, []);
  if (!Array.isArray(views)) return [];
  return reportKey ? views.filter((v) => v.reportKey === reportKey) : views;
}

export function saveEnterpriseView(
  businessId: string,
  name: string,
  query: EnterpriseReportQuery,
  visibleColumns?: string[]
): SavedEnterpriseView {
  const views = listEnterpriseViews(businessId);
  const view: SavedEnterpriseView = {
    id: `ev-${Date.now()}`,
    name: name.trim() || "Saved view",
    reportKey: query.reportKey,
    query: { ...query, page: 1 },
    visibleColumns,
    createdAt: new Date().toISOString(),
  };
  writeJson(`${VIEWS_PREFIX}${businessId}`, [view, ...views].slice(0, 60));
  return view;
}

export function deleteEnterpriseView(businessId: string, viewId: string): void {
  const views = listEnterpriseViews(businessId);
  writeJson(
    `${VIEWS_PREFIX}${businessId}`,
    views.filter((v) => v.id !== viewId)
  );
}

export function listCustomReports(businessId: string): CustomReportConfig[] {
  const items = readJson<CustomReportConfig[]>(`${CUSTOM_PREFIX}${businessId}`, []);
  return Array.isArray(items) ? items : [];
}

export function saveCustomReport(
  businessId: string,
  config: Omit<CustomReportConfig, "id" | "createdAt"> & { id?: string }
): CustomReportConfig {
  const items = listCustomReports(businessId);
  const saved: CustomReportConfig = {
    ...config,
    id: config.id ?? `cr-${Date.now()}`,
    createdAt: new Date().toISOString(),
  };
  const next = [saved, ...items.filter((item) => item.id !== saved.id)].slice(0, 50);
  writeJson(`${CUSTOM_PREFIX}${businessId}`, next);
  return saved;
}

export function deleteCustomReport(businessId: string, id: string): void {
  const items = listCustomReports(businessId);
  writeJson(
    `${CUSTOM_PREFIX}${businessId}`,
    items.filter((item) => item.id !== id)
  );
}
