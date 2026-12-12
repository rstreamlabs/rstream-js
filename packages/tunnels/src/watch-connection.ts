// See LICENSE file in the project root for license information.

import { credentialAuthTokenSchema } from "@rstreamlabs/rstream/auth-token";
import { RstreamHTTPError } from "@rstreamlabs/rstream";
import { requestLifetime } from "./http-lifetime";
import { inventoryURL } from "./inventory-state";
import type { InventoryFilters } from "./inventory-state";
import { jwtDecode } from "jwt-decode";
import { resolveTunnelsEngine } from "./resolution";
import { wsEventsSchema } from "./event";
import type { RstreamAuth } from "./auth";
import type { RstreamAuthJwtPayload } from "@rstreamlabs/rstream/auth-token";
import type { CredentialAuthToken } from "@rstreamlabs/rstream/auth-token";
import type { RstreamCredentials } from "@rstreamlabs/rstream";
import type { WsEvent } from "./event";
import type { RstreamTunnelsClient } from "./tunnels";

/**
 * Configuration for the Watch connection.
 */
export interface WatchConfig {
  /**
   * Short-term authentication token provider.
   */
  auth?: RstreamAuth;
  /** Engine-side filters for inventory events. */
  filters?: InventoryFilters;
  /** Reuses the Node.js client's certificate, HTTP pool and discovery cache for SSE. */
  client?: RstreamTunnelsClient;

  /**
   * Engine URL to connect to. (e.g. "project-endpoint.cluster.example.rstream.test:443").
   */
  engine?: string;

  /**
   * Control-plane API URL used to resolve a managed project endpoint.
   * Defaults to https://rstream.io.
   */
  apiUrl?: string;

  /**
   * Managed tunnels project endpoint.
   * Used when the engine is not set explicitly.
   */
  projectEndpoint?: string;

  /**
   * Control-plane credentials used when resolving a managed project endpoint.
   * Defaults to the watch token itself.
   */
  controlPlaneCredentials?: RstreamCredentials;

  /**
   * Which protocol to use.
   * Defaults to "sse" (Server-Sent Events).
   */
  transport?: "sse" | "websocket";
}

/**
 * Callbacks for the different Watch events.
 */
export interface WatchWsEvents {
  /**
   * Called when a new message event is received.
   */
  onEvent?: (event: WsEvent) => void;

  /**
   * Called when the connection is successfully opened.
   */
  onConnect?: () => void;

  /**
   * Called when the connection is closed.
   */
  onClose?: (error?: unknown) => void;
}

type ConnectionState = "preparing" | "connecting" | "connected" | "closed";

const maxWatchTokenLifetimeSeconds = 3600;
const watchTokenIssuedAtSkewSeconds = 300;

function normalizeTransport(transport?: WatchConfig["transport"]) {
  if (transport === undefined) {
    return "sse";
  }
  if (transport === "sse" || transport === "websocket") {
    return transport;
  }
  throw new Error("Watch: Unsupported transport.");
}

function decodeWatchClaims(token: string): unknown {
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/.test(token))
    return null;
  try {
    if (!jwtDecode<unknown>(token, { header: true })) return null;
    return jwtDecode<unknown>(token);
  } catch {
    return null;
  }
}

function validateWatchQueryToken(token: string): void {
  const parsed = credentialAuthTokenSchema.safeParse(decodeWatchClaims(token));
  if (!parsed.success || parsed.data.type === "pat") {
    throw new Error(
      "Watch requires a short-lived auth or app token for URL-based authentication.",
    );
  }
  const iat = parsed.data.iat;
  const exp = parsed.data.exp;
  const now = Math.floor(Date.now() / 1000);
  if (
    typeof iat !== "number" ||
    typeof exp !== "number" ||
    !Number.isInteger(iat) ||
    !Number.isInteger(exp) ||
    exp <= iat ||
    exp <= now ||
    exp > now + maxWatchTokenLifetimeSeconds ||
    iat > now + watchTokenIssuedAtSkewSeconds ||
    exp - iat > maxWatchTokenLifetimeSeconds
  ) {
    throw new Error(
      "Watch requires a token with a bounded lifetime of at most 3600 seconds.",
    );
  }
  if (!hasWatchOnlyTunnelResources(parsed.data)) {
    throw new Error(
      "Watch requires a fine-grained token limited to client or tunnel list resources for URL-based authentication.",
    );
  }
}

function hasWatchOnlyTunnelResources(
  token: Exclude<CredentialAuthToken, { type: "pat" }>,
): boolean {
  if (!hasWatchOnlyPermissions(token.permissions)) {
    return false;
  }
  const resource = token.resources?.tunnels;
  if (resource === undefined) {
    return false;
  }
  return hasWatchOnlyTunnelResource(resource);
}

type WatchTunnelResource = Exclude<
  NonNullable<RstreamAuthJwtPayload["resources"]>["tunnels"],
  undefined
>;

function hasWatchOnlyTunnelResource(resource: WatchTunnelResource): boolean {
  return watchResourceBranches(resource).every(
    (branch) =>
      (branch.clients || branch.tunnels) && !branch.create && !branch.connect,
  );
}

type WatchResourceBranch = {
  clients: boolean;
  tunnels: boolean;
  create: boolean;
  connect: boolean;
};

function watchResourceBranches(
  resource: WatchTunnelResource,
): WatchResourceBranch[] {
  if ("AND" in resource) {
    return resource.AND.reduce<WatchResourceBranch[]>(
      (branches, child) =>
        branches.flatMap((branch) =>
          watchResourceBranches(child).map((other) => ({
            clients: branch.clients && other.clients,
            tunnels: branch.tunnels && other.tunnels,
            create: branch.create && other.create,
            connect: branch.connect && other.connect,
          })),
        ),
      [{ clients: true, tunnels: true, create: true, connect: true }],
    );
  }
  if ("OR" in resource) return resource.OR.flatMap(watchResourceBranches);
  if (resource.scopes === undefined) {
    return [{ clients: true, tunnels: true, create: true, connect: true }];
  }
  const { clients, tunnels } = resource.scopes;
  const allows = (scope: unknown) => scope !== undefined && scope !== false;
  return [
    {
      clients: clients === undefined || allows(clients.list),
      tunnels: allows(tunnels?.list),
      create: allows(tunnels?.create),
      connect: allows(tunnels?.connect),
    },
  ];
}

function hasWatchOnlyPermissions(
  permissions: RstreamAuthJwtPayload["permissions"],
): boolean {
  if (!Array.isArray(permissions)) {
    return true;
  }
  return permissions.every(
    (permission) => permission === "tunnels.resources.read-only",
  );
}

export class Watch {
  private readonly abort = new AbortController();
  private closeStream?: () => void;
  private connection: EventSource | WebSocket | null = null;
  private connectionState: ConnectionState = "preparing";
  private readonly config: WatchConfig;
  private readonly events: WatchWsEvents;

  constructor(
    config: WatchConfig,
    events: WatchWsEvents,
    private readonly fetchSSE = false,
  ) {
    this.config = config;
    this.events = events;
  }

  public async connect(): Promise<void> {
    if (this.connectionState !== "preparing") {
      throw new Error("Watch: Connection already started or closed.");
    }
    this.connectionState = "connecting";
    try {
      if (
        this.config.client &&
        (this.config.client.usesMTLS || this.config.auth === undefined)
      ) {
        if (this.config.auth !== undefined)
          throw new Error("Watch: Use a token or mTLS, not both.");
        if (normalizeTransport(this.config.transport) !== "sse")
          throw new Error(
            "Watch: Node.js client authentication currently requires SSE.",
          );
        const stream = await this.config.client.openEventStream(
          this.abort.signal,
          this.config.filters,
        );
        this.startStream(stream);
        return;
      }
      const token =
        typeof this.config.auth === "function"
          ? await this.config.auth()
          : this.config.auth;
      this.abort.signal.throwIfAborted();
      if (!token) throw new Error("Watch: Authentication is required.");
      validateWatchQueryToken(token);
      const engine = await resolveTunnelsEngine({
        apiUrl: this.config.apiUrl,
        controlPlaneCredentials: this.config.controlPlaneCredentials,
        engine: this.config.engine,
        projectEndpoint: this.config.projectEndpoint,
        token,
      });
      this.abort.signal.throwIfAborted();
      const transport = normalizeTransport(this.config.transport);
      const base = `https://${engine}`;
      if (transport === "sse") {
        const url = inventoryURL(base + "/api/sse", this.config.filters);
        url.searchParams.set("rstream.token", token);
        if (this.fetchSSE) {
          this.startStream(await this.openQueryStream(url));
          return;
        }
        this.connection = new EventSource(url.toString());
      } else {
        const url = inventoryURL(base + "/api/websocket", this.config.filters);
        url.searchParams.set("rstream.token", token);
        url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
        this.connection = new WebSocket(url.toString());
      }
      this.connection.onopen = () => {
        this.connectionState = "connected";
        this.events.onConnect?.();
      };
      this.connection.onmessage = (msg) => this.handleMessage(msg.data);
      this.connection.onerror = () => {
        if (this.connectionState !== "closed") {
          this.disconnect();
        }
      };
      if (
        typeof WebSocket !== "undefined" &&
        this.connection instanceof WebSocket
      ) {
        this.connection.onerror = () => undefined;
        this.connection.onclose = (event) => {
          if (this.connectionState !== "closed") {
            this.disconnect(
              [1000, 1001, 1005, 1006, 1011, 1012, 1013].includes(event.code)
                ? undefined
                : new Error(
                    "Engine rejected the watch (WebSocket " + event.code + ").",
                  ),
            );
          }
        };
      }
    } catch (error) {
      this.closeStream?.();
      this.closeStream = undefined;
      this.connectionState = this.abort.signal.aborted ? "closed" : "preparing";
      throw error;
    }
  }

  private async openQueryStream(url: URL) {
    const lifetime = requestLifetime([this.abort.signal], 10000);
    try {
      const response = await fetch(url, {
        headers: { Accept: "text/event-stream" },
        signal: lifetime.signal,
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
      });
      if (!response.ok)
        throw new RstreamHTTPError(
          response.status,
          "Engine watch request failed.",
        );
      if (
        !response.headers.get("content-type")?.startsWith("text/event-stream")
      )
        throw new Error("Engine returned an invalid event stream.");
      lifetime.stopTimer();
      return {
        response,
        close: () => {
          lifetime.abort();
          lifetime.close();
        },
      };
    } catch (error) {
      const reason: unknown = lifetime.signal.aborted
        ? lifetime.signal.reason
        : error;
      lifetime.abort();
      lifetime.close();
      throw reason;
    }
  }

  private startStream(stream: { response: Response; close(): void }): void {
    this.closeStream = stream.close;
    this.abort.signal.throwIfAborted();
    if (!stream.response.body)
      throw new Error("Watch: Engine event stream is empty.");
    this.connectionState = "connected";
    this.events.onConnect?.();
    void this.readStream(stream.response.body).then(
      () => this.disconnect(),
      (error: unknown) => this.disconnect(error),
    );
  }

  private async readStream(body: ReadableStream<Uint8Array>): Promise<void> {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    const state = { buffered: "" };
    try {
      while (!this.abort.signal.aborted) {
        const idle = setTimeout(
          () =>
            this.disconnect(
              new DOMException("Engine watch timed out.", "TimeoutError"),
            ),
          75000,
        );
        const chunk = await reader.read().finally(() => clearTimeout(idle));
        if (chunk.done) return;
        state.buffered += decoder.decode(chunk.value, { stream: true });
        const frames = state.buffered.split(/\r?\n\r?\n/);
        state.buffered = frames.pop() ?? "";
        if (state.buffered.length > 1024 * 1024)
          throw new Error("Watch event exceeds the size limit.");
        for (const frame of frames) {
          if (frame.length > 1024 * 1024)
            throw new Error("Watch event exceeds the size limit.");
          const data = frame
            .split(/\r?\n/)
            .filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5).replace(/^ /, ""))
            .join("\n");
          if (data) this.handleMessage(data);
          if (this.abort.signal.aborted) return;
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  private handleMessage(data: string): void {
    try {
      if (typeof data !== "string" || data.length > 1024 * 1024)
        throw new Error("Invalid Engine watch frame.");
      const parsed = wsEventsSchema.parse(JSON.parse(data));
      this.events.onEvent?.(parsed);
    } catch (error) {
      this.disconnect(error);
    }
  }

  public disconnect(error?: unknown): void {
    this.abort.abort();
    this.closeStream?.();
    this.closeStream = undefined;
    if (this.connection) {
      this.connection.onerror = null;
      this.connection.onmessage = null;
      this.connection.onopen = null;
      this.connection.close();
      this.connection = null;
    }
    if (this.connectionState !== "closed") {
      this.connectionState = "closed";
      this.events.onClose?.(error);
    }
  }
}
