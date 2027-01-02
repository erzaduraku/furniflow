"use client";

import { Loader2, MessageCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDateSq } from "@/lib/format/date-sq";
import { cn } from "@/lib/utils";

import { markLinkSent, prepareClientLink, revokeLinks, saveCustomerPhone } from "../../actions/send-actions";
import { SEND_LABELS as L } from "../../labels";
import type { SendCardData } from "../../queries/send-queries";
import { channelHref, type SendChannel } from "../../send";

type Ready = { url: string; linkId: string };

// The token exists only in the browser. A server action refreshes the page and may remount the card, so it is kept here.
const readyLinks = new Map<string, Ready>();

type Props = SendCardData & {
  /** Saves what the screen still holds; an error message stops the sending. */
  beforeSend?: () => Promise<string | null>;
};

/** One card on Oferta and on the client page: prepare the link, then send it from the sender's own app. */
export function SendCard({ projectId, customerName, phone, company, kitchen, hasTotal, quotationId, unsent, activeLinkId, lastSent, beforeSend }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [stored, setReady] = useState<Ready | null>(() => readyLinks.get(projectId) ?? null);
  // A link kept from before a new offer version, a design change or a revocation is not offered again.
  const ready = stored && stored.linkId === activeLinkId && !unsent ? stored : null;
  const [number, setNumber] = useState("");
  const [total, setTotal] = useState("");
  const [message, setMessage] = useState<{ error: boolean; text: string }>();

  const keep = (value: Ready | null) => {
    if (value) readyLinks.set(projectId, value);
    else readyLinks.delete(projectId);
    setReady(value);
  };
  const run = (work: () => Promise<string | null>) => {
    setMessage(undefined);
    startTransition(async () => {
      const error = await work().catch(() => L.failed);
      if (error) setMessage({ error: true, text: error });
      router.refresh();
    });
  };

  const prepare = () =>
    run(async () => {
      keep(null);
      const stop = await beforeSend?.();
      if (stop) return stop;
      const result = await prepareClientLink({ projectId, quotationId: quotationId ?? undefined, total });
      if (!result.ok) return result.error;
      keep({ url: `${window.location.origin}${result.path}`, linkId: result.linkId });
      return null;
    });
  const savePhone = () =>
    run(async () => {
      const result = await saveCustomerPhone(projectId, number);
      return result.ok ? null : result.error;
    });
  const revoke = () =>
    run(async () => {
      const result = await revokeLinks(projectId);
      if (!result.ok) return result.error;
      keep(null);
      setMessage({ error: false, text: L.revoked });
      return null;
    });
  const sent = (channel: SendChannel) => {
    if (ready) void markLinkSent({ projectId, linkId: ready.linkId, channel }).then(() => router.refresh());
  };
  const text = ready ? L.message(customerName.trim().split(/\s+/)[0], kitchen, ready.url, company) : "";
  const copy = () => {
    if (!ready) return;
    void navigator.clipboard.writeText(ready.url).then(() => {
      setMessage({ error: false, text: L.copied });
      sent("copy");
    });
  };
  const secondary = cn(buttonVariants({ variant: "outline" }), "h-[42px] bg-card");

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-3 text-[15px]">
        <span className="font-semibold break-words">{customerName}</span>
        {phone && <span className="tabular-nums">{phone}</span>}
      </div>
      {!phone && (
        <div className="flex gap-2">
          <Input aria-label={L.phone} placeholder={L.phone} inputMode="tel" autoComplete="off" value={number} onChange={(e) => setNumber(e.target.value)} className="h-[42px]" />
          <Button variant="outline" className="h-[42px]" disabled={pending || !number.trim()} onClick={savePhone}>
            {L.savePhone}
          </Button>
        </div>
      )}

      {!ready ? (
        <>
          {!hasTotal && !beforeSend && <Input aria-label={L.total} placeholder={L.total} inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} className="h-[46px] text-right text-lg font-semibold" />}
          <Button className="h-[52px] w-full rounded-lg text-base" disabled={pending || (!hasTotal && !total.trim())} onClick={prepare}>
            {pending && <Loader2 className="animate-spin" aria-hidden />}
            {pending ? L.preparing : lastSent || activeLinkId ? L.again : L.prepare}
          </Button>
        </>
      ) : (
        <>
          {phone && (
            <a href={channelHref("whatsapp", phone, text)} target="_blank" rel="noreferrer" onClick={() => sent("whatsapp")} className="flex h-[52px] w-full items-center justify-center gap-2 rounded-lg bg-success text-base font-semibold text-white">
              <MessageCircle className="size-5" aria-hidden /> {L.whatsapp}
            </a>
          )}
          <div className="grid grid-cols-3 gap-2">
            <a href={channelHref("viber", phone ?? "", text)} onClick={() => sent("viber")} className={secondary}>
              {L.channels.viber}
            </a>
            <a href={channelHref("sms", phone ?? "", text)} onClick={() => sent("sms")} className={secondary}>
              {L.channels.sms}
            </a>
            <button type="button" onClick={copy} className={secondary}>
              {L.copy}
            </button>
          </div>
          <p className="rounded-lg border bg-muted/40 p-3 text-[13px] break-words whitespace-pre-line">{text}</p>
          <Button variant="ghost" className="h-11 text-primary" disabled={pending} onClick={prepare}>
            {L.again}
          </Button>
        </>
      )}

      <p className="text-[13px] text-muted-foreground">{L.hint}</p>
      {lastSent && <p className="text-[13px] font-medium">{lastSent.channel === "copy" ? L.copiedOn(formatDateSq(lastSent.at)) : L.sent(L.channels[lastSent.channel], formatDateSq(lastSent.at))}</p>}
      {activeLinkId && (
        <Button variant="ghost" className="h-11 text-destructive" disabled={pending} onClick={revoke}>
          {L.revoke}
        </Button>
      )}
      {message && (
        <p role={message.error ? "alert" : "status"} className={message.error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
          {message.text}
        </p>
      )}
    </div>
  );
}
