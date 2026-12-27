import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

export default function CustomerNotFound() {
  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Klienti nuk u gjet</CardTitle>
        <CardDescription>
          Ky klient nuk ekziston, është arkivuar ose nuk ke qasje.
        </CardDescription>
      </CardHeader>
      <CardFooter>
        <Link href="/customers" className={buttonVariants({ variant: "outline" })}>
          Kthehu te klientët
        </Link>
      </CardFooter>
    </Card>
  );
}
