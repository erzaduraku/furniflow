"use client";

import { LogOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HEADER_LABELS } from "@/features/shell/labels";
import type { Role } from "@/lib/auth/roles";

import { signOut } from "../actions";
import { ROLE_LABELS } from "../role-labels";

type UserMenuProps = {
  email: string;
  fullName: string | null;
  roles: readonly Role[];
};

/** Up to two initials from the full name, or the first letter of the email. */
export function initialsOf(fullName: string | null, email: string): string {
  const parts = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return (email[0] ?? "?").toUpperCase();
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return `${first}${last}`.toUpperCase();
}

export function UserMenu({ email, fullName, roles }: UserMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon" className="size-11 rounded-full" aria-label={`${HEADER_LABELS.userMenu}: ${fullName ?? email}`} />}
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground" aria-hidden>
          {initialsOf(fullName, email)}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <span className="block truncate font-medium text-foreground">{fullName ?? email}</span>
            {fullName && <span className="block truncate font-normal">{email}</span>}
            <span className="block font-normal">
              {roles.map((role) => ROLE_LABELS[role]).join(", ") || HEADER_LABELS.noRole}
            </span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <form action={signOut}>
          <DropdownMenuItem nativeButton render={<button type="submit" className="w-full" />}>
            <LogOut aria-hidden />
            {HEADER_LABELS.signOut}
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
