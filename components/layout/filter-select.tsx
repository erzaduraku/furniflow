"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const ALL = "__all__";

export type FilterItem = { value: string; label: string };

/** Select for list filters: the `ALL` item maps to "". */
export function FilterSelect({
  label,
  items,
  value,
  onChange,
  className = "w-full sm:w-44",
  disabled,
}: {
  label: string;
  items: FilterItem[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <Select items={items} value={value} disabled={disabled} onValueChange={(next) => onChange(!next || next === ALL ? "" : String(next))}>
      <SelectTrigger className={className} aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
