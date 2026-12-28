"use client";

import * as HoverCardPrimitive from "@radix-ui/react-hover-card";
import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { formatWebTTYCryptoSessionId } from "./webtty-security.js";
import type { ComponentProps } from "react";
export type TerminalCryptoState = "closed" | "failed" | "pending" | "verified";
export type TerminalCryptoInfo = {
  payloadKeyId?: Uint8Array;
  payloadCipher: string;
  payloadTagBits: number;
  keyAgreement: string;
  hybridKeyExchange?: boolean;
  hybridAuthentication?: boolean;
  signature?: string;
};
const classes = (...values: string[]) => values.join(" ");
const HoverCard = HoverCardPrimitive.Root;
const HoverCardTrigger = HoverCardPrimitive.Trigger;
function HoverCardContent({
  className,
  ...props
}: ComponentProps<typeof HoverCardPrimitive.Content>) {
  return (
    <HoverCardPrimitive.Portal>
      <HoverCardPrimitive.Content
        {...props}
        className={`z-50 rounded-md border bg-popover text-popover-foreground shadow-md outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 ${className}`}
      />
    </HoverCardPrimitive.Portal>
  );
}
export function TerminalCryptoBadge({
  info,
  state,
}: {
  info: TerminalCryptoInfo | null;
  state: "closed" | "failed" | "pending" | "verified";
}) {
  const [open, setOpen] = useState(false);
  const verified = state === "verified" && !!info;
  const established = verified || (state === "closed" && !!info);
  const sessionId = formatWebTTYCryptoSessionId(info?.payloadKeyId);
  const title = verified
    ? "End-to-end encrypted"
    : state === "closed" && established
      ? "Secure session ended"
      : state === "failed" || state === "closed"
        ? "Secure session not established"
        : "Secure session starting";
  const body = verified
    ? "This session uses mutual authentication between the browser and the remote device. Terminal input and output are end-to-end encrypted."
    : state === "closed" && established
      ? "This session used authenticated end-to-end encryption. Terminal data was protected until the connection closed."
      : state === "failed" || state === "closed"
        ? "Authenticated end-to-end encryption was required, but mutual verification did not complete. Review the server identity and authorized client identity, then reconnect."
        : "Mutual authentication is being established before terminal data is opened.";
  return (
    <HoverCard
      open={open}
      onOpenChange={setOpen}
      closeDelay={100}
      openDelay={150}
    >
      <HoverCardTrigger asChild>
        <button
          type="button"
          aria-label={title}
          aria-expanded={open}
          onClick={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
          }}
          className={classes(
            "inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors",
            verified
              ? "border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-50"
              : state === "failed"
                ? "border-red-200 bg-red-50 text-red-950 dark:border-red-900 dark:bg-red-950 dark:text-red-50"
                : "border-border bg-muted/40 text-muted-foreground",
          )}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
        </button>
      </HoverCardTrigger>
      <HoverCardContent
        align="start"
        className="max-h-[calc(100dvh-2rem)] w-[min(calc(100vw-2rem),20rem)] overflow-y-auto p-3"
        collisionPadding={12}
        side="left"
        sideOffset={8}
      >
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{body}</p>
        {established && info ? (
          <dl className="mt-3 grid grid-cols-[6.75rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs leading-5">
            {sessionId ? (
              <>
                <dt className="text-muted-foreground">Session</dt>
                <dd className="font-medium text-foreground">{sessionId}</dd>
              </>
            ) : null}
            <dt className="text-muted-foreground">Server identity</dt>
            <dd className="font-medium text-foreground">Verified</dd>
            <dt className="text-muted-foreground">Payload</dt>
            <dd className="font-medium text-foreground">
              {info.payloadCipher}, {info.payloadTagBits}-bit tag
            </dd>
            <dt className="text-muted-foreground">Key exchange</dt>
            <dd className="font-medium text-foreground">{info.keyAgreement}</dd>
            {info.hybridKeyExchange ? (
              <>
                <dt className="text-muted-foreground">Hybrid KEM</dt>
                <dd className="font-medium text-foreground">
                  X25519 + ML-KEM-768
                </dd>
              </>
            ) : null}
            <dt className="text-muted-foreground">Authentication</dt>
            <dd className="font-medium text-foreground">
              {info.hybridAuthentication === undefined
                ? "Mutual endpoint proof"
                : info.hybridAuthentication
                  ? "Hybrid"
                  : "Classical"}
            </dd>
            {info.hybridAuthentication !== undefined ? (
              <>
                <dt className="text-muted-foreground">Signature</dt>
                <dd className="font-medium text-foreground">
                  {info.hybridAuthentication
                    ? "ECDSA P-384 + ML-DSA-65"
                    : info.signature === "ecdsa-p384-sha384"
                      ? "ECDSA P-384"
                      : "ECDSA P-256"}
                </dd>
              </>
            ) : null}
          </dl>
        ) : null}
        {verified && (info.hybridKeyExchange || info.hybridAuthentication) ? (
          <ul className="mt-3 space-y-1 border-t pt-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
            {info.hybridKeyExchange ? <li>Post-quantum key exchange</li> : null}
            {info.hybridAuthentication ? (
              <li>Post-quantum authentication</li>
            ) : null}
          </ul>
        ) : null}
      </HoverCardContent>
    </HoverCard>
  );
}
