import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

export default function CustomerNotFound() {
  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Customer not found</CardTitle>
        <CardDescription>
          This customer does not exist, has been archived, or you do not have access to it.
        </CardDescription>
      </CardHeader>
      <CardFooter>
        <Link href="/customers" className={buttonVariants({ variant: "outline" })}>
          Back to customers
        </Link>
      </CardFooter>
    </Card>
  );
}
