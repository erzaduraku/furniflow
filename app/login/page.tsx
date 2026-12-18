import type { Metadata } from "next";
import { Suspense } from "react";
import { Armchair } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { LoginForm } from "@/features/auth/components/login-form";
import { LOGIN_LABELS } from "@/features/auth/labels";
import { getSafeRedirectPath } from "@/lib/auth/routes";

export const metadata: Metadata = { title: LOGIN_LABELS.pageTitle };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="grid min-h-svh bg-background lg:grid-cols-2">
      <section className="flex flex-col justify-between gap-10 bg-primary p-8 text-primary-foreground sm:p-12">
        <p className="flex items-center gap-3 text-lg font-semibold tracking-tight">
          <span className="flex size-10 items-center justify-center rounded-xl bg-white/15">
            <Armchair className="size-5" aria-hidden />
          </span>
          {LOGIN_LABELS.brand}
        </p>
        <div className="max-w-md space-y-4">
          <h1 className="text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">{LOGIN_LABELS.headline}</h1>
          <p className="text-base text-white/80">{LOGIN_LABELS.sentence}</p>
        </div>
        <p className="text-sm text-white/70">{LOGIN_LABELS.footer}</p>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm space-y-6">
          <h2 className="text-2xl font-semibold tracking-tight">{LOGIN_LABELS.title}</h2>
          <Suspense fallback={<Skeleton className="h-72 w-full rounded-[14px]" />}>
            <LoginFormWithRedirect searchParams={searchParams} />
          </Suspense>
          <p className="rounded-[14px] border bg-card p-4 text-sm text-muted-foreground">{LOGIN_LABELS.clientNote}</p>
        </div>
      </section>
    </main>
  );
}

async function LoginFormWithRedirect({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next } = await searchParams;
  return <LoginForm next={getSafeRedirectPath(next)} />;
}
