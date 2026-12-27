import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

export default function ProjectNotFound() {
  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Projekti nuk u gjet</CardTitle>
        <CardDescription>
          Ky projekt nuk ekziston, është arkivuar ose nuk ke qasje.
        </CardDescription>
      </CardHeader>
      <CardFooter>
        <Link href="/projects" className={buttonVariants({ variant: "outline" })}>
          Kthehu te projektet
        </Link>
      </CardFooter>
    </Card>
  );
}
