import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Boxes,
  Package,
  Tags,
  Tag,
  Scale,
  Warehouse,
  ShoppingCart,
  Receipt,
  Undo2,
  ShoppingBag,
  FileText,
  RotateCcw,
  Users,
  Truck,
  BarChart3,
  Settings,
  Store,
  ScanBarcode,
  Bell,
  Wallet,
  Monitor,
  Archive,
  History,
  ShieldCheck,
  ClipboardList,
  ClipboardPlus,
  ClockAlert,
  Pill,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  Trophy,
} from "lucide-react";

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  /** Phase when the module becomes functional. Modules not yet implemented render as "Coming soon". */
  phase?: number;
  badge?: "coming-soon";
  children?: NavItem[];
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

export const NAVIGATION: NavSection[] = [
  {
    label: "Overview",
    items: [{ title: "Dashboard", href: "/dashboard", icon: LayoutDashboard, phase: 1 }],
  },
  {
    label: "Inventory",
    items: [
      { title: "Products", href: "/inventory/products", icon: Package, phase: 2 },
      { title: "Categories", href: "/inventory/categories", icon: Tags, phase: 2 },
      { title: "Brands", href: "/inventory/brands", icon: Tag, phase: 2 },
      { title: "Units", href: "/inventory/units", icon: Scale, phase: 2 },
      { title: "Stock", href: "/inventory/stock", icon: Warehouse, phase: 2 },
      { title: "Opening Stock", href: "/inventory/opening-stock", icon: ClipboardPlus, phase: 2 },
      {
        title: "Stores & Warehouses",
        href: "/inventory/warehouses",
        icon: Store,
        phase: 2,
      },
      { title: "Transfers", href: "/inventory/transfers", icon: Boxes, phase: 3 },
      { title: "Adjustments", href: "/inventory/adjustments", icon: SlidersHorizontal, phase: 3 },
      { title: "Stock counts", href: "/inventory/counts", icon: ClipboardList, phase: 3 },
      { title: "Barcode", href: "/inventory/barcode", icon: ScanBarcode, phase: 3 },
    ],
  },
  {
    label: "Sales",
    items: [
      { title: "POS", href: "/sales/pos", icon: ShoppingCart, phase: 2 },
      { title: "Invoices", href: "/sales/invoices", icon: FileText, phase: 2 },
      { title: "Quotations", href: "/sales/quotations", icon: ClipboardList, phase: 2 },
      { title: "Returns", href: "/sales/returns", icon: Undo2, phase: 3 },
    ],
  },
  {
    label: "Purchase",
    items: [
      { title: "Orders", href: "/purchase/orders", icon: ShoppingBag, phase: 3 },
      { title: "Invoices", href: "/purchase/invoices", icon: Receipt, phase: 3 },
      { title: "Returns", href: "/purchase/returns", icon: RotateCcw, phase: 3 },
    ],
  },
  {
    label: "People",
    items: [
      { title: "Customers", href: "/customers", icon: Users, phase: 2 },
      { title: "Suppliers", href: "/suppliers", icon: Truck, phase: 2 },
      { title: "Payments", href: "/payments", icon: Wallet, phase: 2 },
      { title: "Outstanding", href: "/outstanding", icon: Receipt, phase: 2 },
    ],
  },
  {
    label: "GST Compliance",
    items: [
      { title: "E-Invoice", href: "/gst/einvoice", icon: ShieldCheck, phase: 2 },
      { title: "E-Way Bill", href: "/gst/ewaybill", icon: Truck, phase: 2 },
    ],
  },
  {
    label: "Insights",
    items: [
      {
        title: "Reports",
        href: "/reports",
        icon: BarChart3,
        phase: 2,
        children: [
          { title: "Reports Centre & GST", href: "/reports", icon: BarChart3, phase: 2 },
          { title: "Sales Register", href: "/reports/sales-register", icon: FileText, phase: 2 },
          { title: "Purchase Register", href: "/reports/purchase-register", icon: Receipt, phase: 2 },
          { title: "Customer Ledger", href: "/reports/customer-ledger", icon: Users, phase: 2 },
          { title: "Expiry & Near-Expiry", href: "/reports/expiry", icon: ClockAlert, phase: 2 },
          { title: "Drug Schedule (H/H1/X)", href: "/reports/schedule", icon: Pill, phase: 2 },
          { title: "Purchase & Deals", href: "/reports/purchase", icon: Receipt, phase: 2 },
          { title: "Top 10 Medicines", href: "/reports/top-medicines", icon: Trophy, phase: 2 },
          { title: "Doctor-wise Sales", href: "/reports/doctor", icon: Stethoscope, phase: 2 },
          { title: "Daily Collection (User)", href: "/reports/daily-collection", icon: Wallet, phase: 2 },
          { title: "My Reports (Builder)", href: "/reports/custom", icon: Sparkles, phase: 2 },
        ],
      },
    ],
  },
  {
    label: "Account",
    items: [{ title: "Settings", href: "/settings", icon: Settings, phase: 1 }],
  },
];

export const SETTINGS_NAVIGATION: NavItem[] = [
  { title: "Business", href: "/settings/business", icon: Store },
  { title: "Users & Roles", href: "/settings/users", icon: Users },
  { title: "Tax", href: "/settings/tax", icon: Receipt },
  { title: "Invoice & Print", href: "/settings/invoice", icon: FileText },
  { title: "Quotations", href: "/settings/quotations", icon: ClipboardList },
  { title: "Document Control", href: "/settings/document-control", icon: History },
  { title: "Inventory", href: "/settings/inventory", icon: Boxes },
  { title: "Sales", href: "/settings/sales", icon: ShoppingCart },
  { title: "Purchase", href: "/settings/purchase", icon: ShoppingBag },
  { title: "Payments", href: "/settings/payments", icon: Wallet },
  { title: "Counters", href: "/settings/counters", icon: Monitor },
  { title: "Warehouses", href: "/settings/warehouses", icon: Warehouse },
  { title: "Notifications", href: "/settings/notifications", icon: Bell },
  { title: "Backup", href: "/settings/backup", icon: Archive },
  { title: "Audit Log", href: "/settings/system/audit", icon: History },
  { title: "System", href: "/settings/system", icon: Settings },
];
