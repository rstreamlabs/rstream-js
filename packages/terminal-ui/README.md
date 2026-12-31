# Shared terminal UI

WebTTY provides remote terminal and command sessions through rstream. `@rstreamlabs/terminal-ui` supplies their React presentation: a tabbed workspace, an xterm surface and an encryption indicator. The host application remains responsible for authorizing a session before opening it.

## First workspace

Use a React 19.2+ TypeScript application with a CSS-capable bundler (the workspace checks
use Node.js 24). Install the package and its peer dependencies with npm:

```sh
npm install @rstreamlabs/terminal-ui react react-dom @radix-ui/react-tabs \
  @radix-ui/react-hover-card lucide-react @xterm/xterm @xterm/addon-fit \
  @xterm/addon-unicode11 @xterm/addon-web-links @xterm/addon-webgl
```

[examples/workspace.tsx](https://github.com/rstreamlabs/rstream-js/blob/main/packages/terminal-ui/examples/workspace.tsx) is a complete typed component,
including imports, a compatible `Button`, CSS and an abortable authorization
callback. Copy it into your client application and render `<TerminalWorkspace />`.

```tsx
"use client";

import { useCallback } from "react";
import type { ButtonHTMLAttributes } from "react";
import { WebTTYWorkspace } from "@rstreamlabs/terminal-ui";
import type { WebTTYConnection } from "@rstreamlabs/terminal-ui";
import "@xterm/xterm/css/xterm.css";
import "@rstreamlabs/terminal-ui/theme.css";

function Button({
  variant,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "outline" }) {
  return <button type="button" data-variant={variant} {...props} />;
}

export function TerminalWorkspace() {
  const prepareSession = useCallback(
    async (signal: AbortSignal): Promise<WebTTYConnection> => {
      const response = await fetch("/api/terminal/session", {
        method: "POST",
        cache: "no-store",
        signal,
      });
      if (!response.ok) throw new Error("Terminal authorization failed.");
      const value: unknown = await response.json();
      if (
        value === null ||
        typeof value !== "object" ||
        !("url" in value) ||
        typeof value.url !== "string" ||
        !("transport" in value) ||
        (value.transport !== "websocket" && value.transport !== "webtransport")
      )
        throw new Error("Invalid terminal authorization response.");
      return { url: value.url, transport: value.transport };
    },
    [],
  );
  return (
    <WebTTYWorkspace
      Button={Button}
      prepareSession={prepareSession}
      onPreparationError={() => window.alert("Terminal authorization failed.")}
      style={{ height: 400 }}
    />
  );
}
```

It imports the two stylesheets once; if your host already imports them globally,
keep only that global import. Non-framework TypeScript hosts can use the small
[CSS declaration](https://github.com/rstreamlabs/rstream-js/blob/main/packages/terminal-ui/examples/assets.d.ts) with their own bundler's CSS handling.

TypeScript hosts also need `@types/react` and their normal React JSX/bundler
configuration; framework starter projects normally provide these.

Each new tab calls `POST /api/terminal/session`. Implement this route on your
backend. Authenticate the user, check access to the selected terminal and
return a non-2xx response if access is denied.

The [browser SDK guide](https://rstream.io/docs/webtty/sdk-browser) shows how
to resolve the server endpoint and issue a [short-lived grant](https://github.com/rstreamlabs/rstream-js/blob/main/packages/tunnels/README.md#scoped-auth-tokens)
for that terminal. Return the URL and transport together, as advertised by
the server.

- WebSocket — `{"url":"wss://…?rstream.token=…","transport":"websocket"}`
- WebTransport — `{"url":"https://…?rstream.token=…","transport":"webtransport"}`

Keep token creation on the backend and the URL out of logs. If the server
requires end-to-end encryption, also provide the trusted endpoint and crypto
configuration expected by `WebTTYConnection`.

The tab shows a connected terminal once the server acknowledges the session.
Closing a tab releases its reader. Existing managed detached
executions retain their separate server lifecycle. Tailwind v4 hosts also need
`@source "../node_modules/@rstreamlabs/terminal-ui/dist"` in their CSS, with the
path relative to that stylesheet. Provide the host `--background` theme token.

In this checkout, `npm run build --workspace @rstreamlabs/terminal-ui` followed by
`npm run type-check --workspace @rstreamlabs/terminal-ui` compiles both the library
and the example. Runtime tests cover authorization expiry, cancellation, tab
ownership and cleanup with a real local WebTTY fixture.

`WebTTYWorkspace` owns tabs, connection status and terminal cleanup. Supply a
`prepareSession` function that obtains a fresh authorized connection for each
new terminal, plus the application's `Button` component. Keep this callback
stable with `useCallback`. It receives an `AbortSignal`: pass it to authorization
requests so unmounting or changing permissions cancels the work. Late results are
discarded even if the provider cannot cancel. Concurrent clicks prepare one tab
at a time; existing sessions remain mounted when switching tabs. Keep authorization on
the application backend: the workspace does not store a long-lived credential
or mint tokens itself. A fixed shared connection can instead return its existing
URL; its authorization still expires according to the issuer's policy.

`TerminalFrame` is controlled: its host owns tabs and active selection and supplies
`renderTab`, optional fullscreen navigation and a security badge. Up to five tabs
can be opened. Switching tabs keeps inactive panels mounted.

`TerminalSurface` owns xterm, addons, sizing and theme changes. A transport adapter
owns input/output and session completion. It must disable input when a session
closes, stop readers on unmount and never replay terminal input.

`TerminalCryptoBadge` displays verified public session metadata. Transport-only
sessions do not display an end-to-end encryption badge. Do not pass keys or
credentials to the badge.

Follow [Contributing](https://github.com/rstreamlabs/rstream-js/blob/main/CONTRIBUTING.md) for workspace checks and package maintenance.

## Session security

Each tab reports the suite acknowledged by its own WebTTY connection.
The security card shows the key exchange and the signature independently.
For example, HPKE X-Wing with ECDSA P-384 carries the post-quantum key
exchange indicator. The post-quantum authentication indicator requires
the ML-DSA-65 and ECDSA P-384 composite signature. A configured policy
or a proposed key grant alone cannot activate either indicator.

Use `keyrings` with `cryptoPolicy` in the session security configuration
to negotiate among enrolled identities. A reconnect obtains a fresh
configuration from the session factory.
