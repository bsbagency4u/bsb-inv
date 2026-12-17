"use client";

import * as React from "react";
import { encodeCode128B } from "@/lib/barcode";

export function BarcodePreview({
  value,
  height = 40,
  showText = true,
  className,
}: {
  value: string;
  height?: number;
  showText?: boolean;
  className?: string;
}) {
  const trimmed = value.trim();
  const bits = React.useMemo(() => encodeCode128B(trimmed), [trimmed]);
  if (!bits) return null;

  const quietZone = 6;
  const totalWidth = bits.length + quietZone * 2;
  const textHeight = showText ? 12 : 0;
  const totalHeight = height + textHeight;

  const bars: Array<{ x: number; width: number }> = [];
  let i = 0;
  while (i < bits.length) {
    if (bits[i] === "1") {
      let run = 1;
      while (i + run < bits.length && bits[i + run] === "1") run += 1;
      bars.push({ x: quietZone + i, width: run });
      i += run;
    } else {
      i += 1;
    }
  }

  return (
    <svg
      viewBox={`0 0 ${totalWidth} ${totalHeight}`}
      className={className ?? "h-12 w-full max-w-[240px]"}
      preserveAspectRatio="xMidYMid meet"
      shapeRendering="crispEdges"
      role="img"
      aria-label={`Barcode ${trimmed}`}
    >
      <rect width={totalWidth} height={totalHeight} fill="#ffffff" />
      {bars.map((bar) => (
        <rect
          key={bar.x}
          x={bar.x}
          y={0}
          width={bar.width}
          height={height}
          fill="#111111"
        />
      ))}
      {showText ? (
        <text
          x={totalWidth / 2}
          y={height + 10}
          textAnchor="middle"
          fontFamily="ui-monospace, monospace"
          fontSize="9"
          fill="#111111"
        >
          {trimmed}
        </text>
      ) : null}
    </svg>
  );
}
