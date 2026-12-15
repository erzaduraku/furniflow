"use client";

import { Loader2, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDebouncedCallback } from "@/features/customers/hooks/use-debounced-callback";

import {
  PROJECT_SORTS,
  projectListHref,
  UNASSIGNED,
  type ProjectSearchParams,
} from "../schemas/project-search";
import { PROJECT_STATUSES, PROJECT_TYPES, STATUS_LABELS, TYPE_LABELS } from "../status";
import type { EmployeeOption } from "../types";

const ALL = "__all__";

type Props = {
  params: ProjectSearchParams;
  staff: EmployeeOption[];
  /** Admins can switch to archived projects. */
  showViews: boolean;
};

type Item = { value: string; label: string };

function FilterSelect({
  label,
  items,
  value,
  onChange,
  className = "w-full sm:w-44",
}: {
  label: string;
  items: Item[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <Select items={items} value={value} onValueChange={(next) => onChange(!next || next === ALL ? "" : String(next))}>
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

export function ProjectFilters({ params, staff, showViews }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [search, setSearch] = useState(params.q);
  const [customer, setCustomer] = useState(params.customer);

  // Any filter change returns to the first page.
  const navigate = (next: Partial<ProjectSearchParams>) => {
    startTransition(() => {
      router.replace(projectListHref({ ...params, q: search, customer, page: 1, ...next }), { scroll: false });
    });
  };
  const debouncedSearch = useDebouncedCallback((value: string) => navigate({ q: value }), 300);
  const debouncedCustomer = useDebouncedCallback((value: string) => navigate({ customer: value }), 300);

  const statusItems = [{ value: ALL, label: "All statuses" }, ...PROJECT_STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] }))];
  const typeItems = [{ value: ALL, label: "All types" }, ...PROJECT_TYPES.map((value) => ({ value, label: TYPE_LABELS[value] }))];
  const staffItems = [
    { value: ALL, label: "Anyone" },
    { value: UNASSIGNED, label: "Unassigned" },
    ...staff.map((person) => ({ value: person.id, label: person.name })),
  ];
  const sortItems = PROJECT_SORTS.map((value) => ({ value, label: value === "newest" ? "Newest first" : "Oldest first" }));
  const viewItems = [
    { value: "active", label: "Active" },
    { value: "archived", label: "Archived" },
  ];

  return (
    <div className="space-y-2" role="search">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={search}
            maxLength={100}
            placeholder="Search project name or code"
            aria-label="Search projects"
            className="pl-8"
            onChange={(event) => {
              setSearch(event.target.value);
              debouncedSearch(event.target.value);
            }}
          />
          {pending && (
            <Loader2
              className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
              aria-label="Loading"
            />
          )}
        </div>
        <Input
          type="search"
          value={customer}
          maxLength={100}
          placeholder="Customer name"
          aria-label="Search by customer"
          className="sm:w-56"
          onChange={(event) => {
            setCustomer(event.target.value);
            debouncedCustomer(event.target.value);
          }}
        />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <FilterSelect label="Filter by status" items={statusItems} value={params.status || ALL} onChange={(status) => navigate({ status: status as ProjectSearchParams["status"] })} className="w-full sm:w-56" />
        <FilterSelect label="Filter by project type" items={typeItems} value={params.type || ALL} onChange={(type) => navigate({ type: type as ProjectSearchParams["type"] })} />
        <FilterSelect
          label="Filter by assigned employee"
          items={staffItems}
          value={staffItems.some((item) => item.value === params.assignee) ? params.assignee || ALL : ALL}
          onChange={(assignee) => navigate({ assignee })}
        />
        <FilterSelect label="Sort projects" items={sortItems} value={params.sort} onChange={(sort) => sort && navigate({ sort: sort as ProjectSearchParams["sort"] })} className="w-full sm:w-40" />
        {showViews && (
          <FilterSelect label="Active or archived" items={viewItems} value={params.view} onChange={(view) => view && navigate({ view: view as ProjectSearchParams["view"] })} className="w-full sm:w-36" />
        )}
      </div>
    </div>
  );
}
