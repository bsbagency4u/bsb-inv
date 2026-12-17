"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { formatExpiryMmYy, parseExpiryInput } from "@/lib/expiry-date";
import { cn } from "@/lib/utils";

export function ExpiryDateInput({
  value,
  onChange,
  id,
  className,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (isoDate: string) => void;
  id?: string;
  className?: string;
  "aria-label"?: string;
}) {
  const [text, setText] = React.useState(() => formatExpiryMmYy(value));
  const [focused, setFocused] = React.useState(false);
  const displayValue = focused ? text : formatExpiryMmYy(value);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    let next = event.target.value;
    // Auto-insert '-' when typing 4 digits like "0827" -> "08-27"
    const digitsOnly = next.replace(/\D/g, "");
    if (/^\d{3,4}$/.test(next) && digitsOnly.length <= 4) {
      next = `${digitsOnly.slice(0, 2)}-${digitsOnly.slice(2)}`;
    }
    setText(next);
    if (!next.trim()) {
      onChange("");
      return;
    }
    const parsed = parseExpiryInput(next);
    if (parsed) {
      onChange(parsed);
    }
  };

  const handleBlur = () => {
    setFocused(false);
    if (!text.trim()) {
      onChange("");
      return;
    }
    const parsed = parseExpiryInput(text);
    if (parsed) {
      onChange(parsed);
      setText(formatExpiryMmYy(parsed));
    }
  };

  return (
    <Input
      id={id}
      type="text"
      inputMode="numeric"
      value={displayValue}
      onFocus={() => {
        setText(formatExpiryMmYy(value));
        setFocused(true);
      }}
      onChange={handleChange}
      onBlur={handleBlur}
      placeholder="MM-YY"
      maxLength={10}
      aria-label={ariaLabel ?? "Expiry date (MM-YY)"}
      className={cn("tabular-nums", className)}
    />
  );
}
