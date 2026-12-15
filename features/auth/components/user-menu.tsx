"use client";

import { LogOut, User } from "lucide-react";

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
import type { Role } from "@/lib/auth/roles";

import { signOut } from "../actions";
import { ROLE_LABELS } from "../role-labels";

type UserMenuProps = {
  email: string;
  fullName: string | null;
  roles: readonly Role[];
};

export function UserMenu({ email, fullName, roles }: UserMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="gap-2" />}>
        <User aria-hidden />
        <span className="max-w-40 truncate">{fullName ?? email}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <span className="block truncate font-medium text-foreground">{fullName ?? email}</span>
            {fullName && <span className="block truncate font-normal">{email}</span>}
            <span className="block font-normal">
              {roles.map((role) => ROLE_LABELS[role]).join(", ") || "No role"}
            </span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <form action={signOut}>
          <DropdownMenuItem nativeButton render={<button type="submit" className="w-full" />}>
            <LogOut aria-hidden />
            Sign out
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
