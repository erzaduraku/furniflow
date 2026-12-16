/** Print views: no app shell, so the browser's print / "Save as PDF" output contains the document only. */
export default function PrintLayout({ children }: LayoutProps<"/">) {
  return <main className="mx-auto max-w-[1200px] space-y-8 p-6 print:max-w-none print:p-0">{children}</main>;
}
