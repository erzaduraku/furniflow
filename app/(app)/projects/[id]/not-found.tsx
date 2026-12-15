import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

export default function ProjectNotFound() {
  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Project not found</CardTitle>
        <CardDescription>
          This project does not exist, has been archived, or you do not have access to it.
        </CardDescription>
      </CardHeader>
      <CardFooter>
        <Link href="/projects" className={buttonVariants({ variant: "outline" })}>
          Back to projects
        </Link>
      </CardFooter>
    </Card>
  );
}
