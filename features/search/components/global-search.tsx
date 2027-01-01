"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FolderKanban, Loader2, Receipt, Search, User, X, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

import { globalSearch } from "../actions";
import { SEARCH_LABELS } from "../labels";
import { EMPTY_SEARCH_RESULTS, type SearchHit, type SearchResults } from "../types";

const DEBOUNCE_MS = 250;

type Group = { key: keyof SearchResults; label: string; icon: LucideIcon };
const GROUPS: readonly Group[] = [
  { key: "projects", label: SEARCH_LABELS.projects, icon: FolderKanban },
  { key: "customers", label: SEARCH_LABELS.customers, icon: User },
  { key: "quotations", label: SEARCH_LABELS.quotations, icon: Receipt },
];

/** Header search with a results dropdown (combobox pattern: arrows move, Enter opens, Esc closes). */
export function GlobalSearch() {
  const router = useRouter();
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults>(EMPTY_SEARCH_RESULTS);
  const [searched, setSearched] = useState("");
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [pending, startTransition] = useTransition();

  const trimmed = query.trim();
  const visible = trimmed.length >= 2 ? results : EMPTY_SEARCH_RESULTS;
  const hits: SearchHit[] = GROUPS.flatMap((group) => visible[group.key]);

  useEffect(() => {
    if (trimmed.length < 2) return;
    const timer = window.setTimeout(() => {
      startTransition(async () => {
        try {
          const next = await globalSearch(trimmed);
          setResults(next);
          setFailed(false);
        } catch {
          setResults(EMPTY_SEARCH_RESULTS);
          setFailed(true);
        }
        setSearched(trimmed);
        setActive(-1);
      });
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [trimmed]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function go(hit: SearchHit) {
    setOpen(false);
    setQuery("");
    setResults(EMPTY_SEARCH_RESULTS);
    router.push(hit.href);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setOpen(false);
      return;
    }
    if (!hits.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive((index) => (index + 1) % hits.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => (index <= 0 ? hits.length - 1 : index - 1));
    } else if (event.key === "Enter" && active >= 0 && hits[active]) {
      event.preventDefault();
      go(hits[active]);
    }
  }

  const showDropdown = open && trimmed.length > 0;
  const stale = trimmed !== searched;
  let status: string | null = null;
  if (trimmed.length < 2) status = SEARCH_LABELS.minChars;
  else if (pending || stale) status = hits.length ? null : SEARCH_LABELS.searching;
  else if (failed) status = SEARCH_LABELS.failed;
  else if (!hits.length) status = SEARCH_LABELS.noResults;

  const offsets = GROUPS.map((_, groupIndex) => GROUPS.slice(0, groupIndex).reduce((sum, group) => sum + visible[group.key].length, 0));
  return (
    <div ref={rootRef} className="relative w-full max-w-[460px]">
      <label htmlFor={`${listId}-input`} className="sr-only">
        {SEARCH_LABELS.label}
      </label>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input
        id={`${listId}-input`}
        type="search"
        role="combobox"
        aria-expanded={showDropdown}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={query}
        placeholder={SEARCH_LABELS.placeholder}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="h-11.5 w-full rounded-lg border border-line-strong bg-card pr-10 pl-10 text-[15px] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 [&::-webkit-search-cancel-button]:hidden"
      />
      {query && (
        <button
          type="button"
          aria-label={SEARCH_LABELS.clear}
          onClick={() => {
            setQuery("");
            setResults(EMPTY_SEARCH_RESULTS);
          }}
          className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
        >
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <X className="size-4" aria-hidden />}
        </button>
      )}

      {showDropdown && (
        <div
          id={listId}
          role="listbox"
          aria-label={SEARCH_LABELS.label}
          className="absolute top-full right-0 left-0 z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-xl border bg-popover p-2 shadow-lg"
        >
          {status && <p className="px-3 py-2 text-sm text-muted-foreground" role="status">{status}</p>}
          {GROUPS.map((group, groupIndex) => {
            const items = visible[group.key];
            if (!items.length) return null;
            return (
              <div key={group.key} role="group" aria-label={group.label} className="py-1">
                <p className="px-3 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{group.label}</p>
                {items.map((hit, itemIndex) => {
                  const index = (offsets[groupIndex] ?? 0) + itemIndex;
                  const isActive = index === active;
                  return (
                    <Link
                      key={hit.id}
                      id={`${listId}-${index}`}
                      role="option"
                      aria-selected={isActive}
                      href={hit.href}
                      onClick={(event) => {
                        event.preventDefault();
                        go(hit);
                      }}
                      className={cn("flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-accent", isActive && "bg-accent")}
                    >
                      <group.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{hit.title}</span>
                        {hit.subtitle && <span className="block truncate text-xs text-muted-foreground">{hit.subtitle}</span>}
                      </span>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
