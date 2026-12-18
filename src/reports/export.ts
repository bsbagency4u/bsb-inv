import type { ReportColumn, ReportSummaryItem } from "./types";

type ExportRow = Record<string, string | number | null | undefined>;

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function cellText(value: string | number | null | undefined): string {
  if (value == null) return "";
  return String(value);
}

export function reportToCsv(result: { columns: ReportColumn[]; rows: ExportRow[] }): string {
  const header = result.columns.map((column) => csvEscape(column.label)).join(",");
  const lines = result.rows.map((row) =>
    result.columns.map((column) => csvEscape(cellText(row[column.key]))).join(",")
  );
  return [header, ...lines].join("\n");
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function reportToExcelXml(
  title: string,
  columns: ReportColumn[],
  rows: ExportRow[],
  totals?: Record<string, number>
): string {
  const sheetName = xmlEscape(title.slice(0, 31) || "Report");
  const headerCells = columns
    .map(
      (col) =>
        `<Cell ss:StyleID="sHeader"><Data ss:Type="String">${xmlEscape(col.label)}</Data></Cell>`
    )
    .join("");

  const dataRows = rows
    .map((row) => {
      const cells = columns
        .map((col) => {
          const val = row[col.key];
          if (val == null || val === "") {
            return `<Cell><Data ss:Type="String"></Data></Cell>`;
          }
          if (typeof val === "number" && Number.isFinite(val)) {
            return `<Cell><Data ss:Type="Number">${val}</Data></Cell>`;
          }
          return `<Cell><Data ss:Type="String">${xmlEscape(String(val))}</Data></Cell>`;
        })
        .join("");
      return `<Row>${cells}</Row>`;
    })
    .join("");

  let totalsRow = "";
  if (totals && Object.keys(totals).length > 0) {
    const cells = columns
      .map((col, idx) => {
        const totalVal = totals[col.key];
        if (typeof totalVal === "number" && Number.isFinite(totalVal)) {
          return `<Cell ss:StyleID="sTotal"><Data ss:Type="Number">${totalVal}</Data></Cell>`;
        }
        if (idx === 0) {
          return `<Cell ss:StyleID="sTotal"><Data ss:Type="String">Totals</Data></Cell>`;
        }
        return `<Cell ss:StyleID="sTotal"><Data ss:Type="String"></Data></Cell>`;
      })
      .join("");
    totalsRow = `<Row>${cells}</Row>`;
  }

  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="sHeader">
   <Font ss:Bold="1"/>
   <Interior ss:Color="#F3F4F6" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="sTotal">
   <Font ss:Bold="1"/>
   <Interior ss:Color="#E5E7EB" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="${sheetName}">
  <Table>
   <Row>${headerCells}</Row>
   ${dataRows}
   ${totalsRow}
  </Table>
 </Worksheet>
</Workbook>`;
}

export function downloadExcel(
  filename: string,
  title: string,
  columns: ReportColumn[],
  rows: ExportRow[],
  totals?: Record<string, number>
): void {
  const xml = reportToExcelXml(title, columns, rows, totals);
  const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".xls") ? filename : `${filename}.xls`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export interface PrintReportOptions {
  businessName?: string;
  subtitle?: string;
  summary?: ReportSummaryItem[];
  totals?: Record<string, number>;
  currency?: string;
}

export function printReport(
  title: string,
  columns: ReportColumn[],
  rows: ExportRow[],
  options?: PrintReportOptions
): void {
  const header = columns
    .map(
      (column) =>
        `<th style="text-align:${column.align ?? "left"}">${xmlEscape(column.label)}</th>`
    )
    .join("");
  const body = rows
    .map(
      (row) =>
        `<tr>${columns
          .map((column) => {
            const raw = row[column.key];
            const text = raw == null || raw === "" ? "—" : String(raw);
            return `<td style="text-align:${column.align ?? "left"}">${xmlEscape(text)}</td>`;
          })
          .join("")}</tr>`
    )
    .join("");

  let footerRow = "";
  if (options?.totals && Object.keys(options.totals).length > 0) {
    footerRow = `<tfoot><tr>${columns
      .map((column, index) => {
        const total = options.totals?.[column.key];
        const text =
          typeof total === "number"
            ? total.toLocaleString("en-IN", { maximumFractionDigits: 2 })
            : index === 0
              ? "Total"
              : "";
        return `<th style="text-align:${column.align ?? "left"}">${xmlEscape(text)}</th>`;
      })
      .join("")}</tr></tfoot>`;
  }

  const summaryHtml =
    options?.summary && options.summary.length > 0
      ? `<div class="summary">${options.summary
          .map(
            (item) =>
              `<div class="kpi"><span>${xmlEscape(item.label)}</span><strong>${xmlEscape(
                item.value.toLocaleString("en-IN", { maximumFractionDigits: 2 })
              )}</strong></div>`
          )
          .join("")}</div>`
      : "";

  const html = `<!doctype html><html><head><title>${xmlEscape(title)}</title>
<style>
  @page { margin: 12mm; }
  body { font-family: ui-sans-serif, system-ui, sans-serif; padding: 16px; color: #131722; }
  .meta { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1px solid #d1d5db; padding-bottom: 8px; margin-bottom: 12px; }
  .biz { font-size: 13px; font-weight: 700; color: #111827; }
  .sub { font-size: 11px; color: #4b5563; margin-top: 2px; }
  h1 { font-size: 17px; margin: 4px 0 4px; }
  .summary { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 12px; }
  .kpi { border: 1px solid #e5e7eb; border-radius: 6px; padding: 6px 10px; background: #f9fafb; }
  .kpi span { display: block; font-size: 10px; color: #6b7280; text-transform: uppercase; }
  .kpi strong { font-size: 13px; color: #111827; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  thead { display: table-header-group; }
  tfoot { display: table-footer-group; }
  th, td { border: 1px solid #e4e7ec; padding: 5px 7px; }
  th { background: #f3f4f6; font-weight: 600; }
  tr { page-break-inside: avoid; }
</style></head><body>
<div class="meta">
  <div>
    ${options?.businessName ? `<div class="biz">${xmlEscape(options.businessName)}</div>` : ""}
    <h1>${xmlEscape(title)}</h1>
    ${options?.subtitle ? `<div class="sub">${xmlEscape(options.subtitle)}</div>` : ""}
  </div>
  <div class="sub">Printed: ${xmlEscape(new Date().toLocaleString())}</div>
</div>
${summaryHtml}
<table><thead><tr>${header}</tr></thead><tbody>${body}</tbody>${footerRow}</table>
</body></html>`;

  const frame = document.createElement("iframe");
  frame.style.position = "fixed";
  frame.style.right = "0";
  frame.style.bottom = "0";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) {
    frame.remove();
    window.print();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  frame.contentWindow?.focus();
  frame.contentWindow?.print();
  window.setTimeout(() => frame.remove(), 500);
}
