"use client";

import { Loader2, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import { submitChangeRequest } from "../actions/portal-actions";
import { checkReferenceImage } from "../schemas";
import { CATEGORY_LABELS, CHANGE_REQUEST_CATEGORIES, type ChangeRequestCategory } from "../status";

const ITEMS = CHANGE_REQUEST_CATEGORIES.map((value) => ({ value, label: CATEGORY_LABELS[value] }));

/** Submits a change request for the version the client is looking at. It never changes the design itself. */
export function ChangeRequestForm({ projectId, designReviewId }: { projectId: string; designReviewId: string | null }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [category, setCategory] = useState<ChangeRequestCategory>("other");
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(undefined);
    setDone(false);
    const data = new FormData(e.currentTarget);
    data.set("projectId", projectId);
    data.set("category", category);
    if (designReviewId) data.set("designReviewId", designReviewId);
    const file = data.get("image");
    if (file instanceof File && file.size > 0) {
      const check = checkReferenceImage(file);
      if (!check.ok) return setError(check.error);
    }
    startTransition(async () => {
      const result = await submitChangeRequest(data);
      if (!result.ok) return setError(result.error);
      form.current?.reset();
      setCategory("other");
      setDone(true);
      router.refresh();
    });
  };

  return (
    <form ref={form} onSubmit={onSubmit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Topic</Label>
          <Select items={ITEMS} value={category} onValueChange={(v) => v && setCategory(v as ChangeRequestCategory)}>
            <SelectTrigger className="w-full" aria-label="Topic">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cr-title">Short title</Label>
          <Input id="cr-title" name="title" required maxLength={200} placeholder="e.g. Darker cabinet fronts" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="cr-description">What would you like to change?</Label>
        <Textarea id="cr-description" name="description" required maxLength={5000} rows={4} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="cr-image">Reference image (optional, PNG/JPEG/WebP, max 5 MB)</Label>
        <Input id="cr-image" name="image" type="file" accept="image/png,image/jpeg,image/webp" />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />} Submit request
        </Button>
        {done && (
          <p role="status" className="text-sm text-emerald-700">
            Request submitted. The workshop will review it.
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
