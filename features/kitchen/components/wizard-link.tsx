import Link from "next/link";
import type { ComponentProps } from "react";

type Props = Omit<ComponentProps<"a">, "href"> & { href: string };

export const isWizardPath = (href: string) => /^\/projects\/[^/]+\/kitchen(\/|$)/.test(href);

/** A link that may open the kitchen steps. They get a full page load, so they never start with another screen's editors. */
export function WizardLink({ href, ...props }: Props) {
  return isWizardPath(href) ? <a href={href} {...props} /> : <Link href={href} {...props} />;
}
