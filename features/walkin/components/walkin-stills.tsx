import { STOP_TITLES } from "../labels";
import type { PortalWalkin } from "../queries";

import { ApproveLink } from "./walkin-player";

/** Reduced motion (or no video decoder): the five stops as pictures with their labels. */
export function WalkinStills({ walkin, approveHref }: { walkin: PortalWalkin; approveHref: string }) {
  return (
    <div className="absolute inset-0 overflow-y-auto bg-neutral-950 px-4 pt-16 pb-10 text-white">
      <ol className="mx-auto max-w-sm space-y-8">
        {walkin.data.stops.map((stop, i) => (
          <li key={stop.key} className="space-y-2">
            {/* Signed, short-lived storage URL: plain <img> (next/image would cache it beyond its validity). */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={walkin.stillUrls[i]} alt={STOP_TITLES[stop.key]} width={720} height={1280} className="h-auto w-full rounded-lg" />
            <h2 className="text-xl font-semibold">{STOP_TITLES[stop.key]}</h2>
            {stop.labels.map((line) => (
              <p key={line} className="text-sm">
                {line}
              </p>
            ))}
          </li>
        ))}
      </ol>
      <div className="mt-8 flex justify-center">
        <ApproveLink walkin={walkin} href={approveHref} />
      </div>
    </div>
  );
}
