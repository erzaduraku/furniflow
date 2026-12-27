import Link from "next/link";
import { Users } from "lucide-react";

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import { formatDate, fullName } from "../format";
import type { CustomerListItem } from "../types";

export function CustomerTable({ customers, filtered }: { customers: CustomerListItem[]; filtered: boolean }) {
  if (customers.length === 0) {
    return (
      <Card>
        <CardHeader className="items-center text-center">
          <Users className="mx-auto size-8 text-muted-foreground" aria-hidden />
          <CardTitle>{filtered ? "Asnjë klient nuk përputhet" : "Ende nuk ka klientë"}</CardTitle>
          <CardDescription>
            {filtered
              ? "Provo një kërkim tjetër ose hiq filtrat."
              : "Këtu dalin klientët që shton ose klientët e projekteve ku je i caktuar."}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Emri</TableHead>
            <TableHead className="hidden md:table-cell">Email</TableHead>
            <TableHead className="hidden sm:table-cell">Telefoni</TableHead>
            <TableHead>Qyteti</TableHead>
            <TableHead className="hidden lg:table-cell">Krijuar</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {customers.map((customer) => (
            <TableRow key={customer.id}>
              <TableCell className="font-medium">
                <Link href={`/customers/${customer.id}`} className="hover:underline">
                  {fullName(customer)}
                </Link>
                <div className="text-xs text-muted-foreground md:hidden">{customer.email}</div>
              </TableCell>
              <TableCell className="hidden md:table-cell">{customer.email ?? "—"}</TableCell>
              <TableCell className="hidden sm:table-cell">{customer.phone ?? "—"}</TableCell>
              <TableCell>{customer.city ?? "—"}</TableCell>
              <TableCell className="hidden lg:table-cell">{formatDate(customer.created_at)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function CustomerTableSkeleton() {
  return (
    <div className="space-y-2 rounded-xl border p-4" aria-busy="true" aria-label="Klientët po ngarkohen">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="h-8 animate-pulse rounded-md bg-muted" />
      ))}
    </div>
  );
}
