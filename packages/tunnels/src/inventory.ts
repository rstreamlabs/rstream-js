// See LICENSE file in the project root for license information.

import { reduceInventory } from "./inventory-state";
import { RstreamHTTPError } from "@rstreamlabs/rstream";
import { Watch } from "./watch-connection";
import type { InventoryFilters } from "./inventory-state";
import type { InventorySnapshot } from "./inventory-state";
import type { WatchConfig } from "./watch-connection";

export interface InventoryWatchOptions {
  filters?: InventoryFilters;
  signal?: AbortSignal;
}

function transient(error: unknown): boolean {
  if (error === undefined) return true;
  if (error instanceof RstreamHTTPError)
    return [408, 429, 500, 502, 503, 504].includes(error.status);
  if (!(error instanceof Error)) return false;
  if (error.name === "TimeoutError") return true;
  const cause = error.cause instanceof Error ? error.cause : error;
  if ("code" in cause && typeof cause.code === "string")
    return [
      "ECONNRESET",
      "ECONNREFUSED",
      "ETIMEDOUT",
      "EPIPE",
      "ENOTFOUND",
      "EAI_AGAIN",
      "ENETUNREACH",
      "EHOSTUNREACH",
      "UND_ERR_SOCKET",
      "UND_ERR_CONNECT_TIMEOUT",
    ].includes(cause.code);
  return (
    error instanceof TypeError &&
    /^(fetch failed|failed to fetch|networkerror when attempting to fetch resource\.|load failed|terminated)$/i.test(
      error.message,
    )
  );
}

type ReadResult = IteratorResult<InventorySnapshot, undefined>;
type Reader = {
  resolve(result: ReadResult): void;
  reject(error: unknown): void;
};

class InventoryIterator implements AsyncIterableIterator<InventorySnapshot> {
  private snapshot?: InventorySnapshot;
  private pending?: Reader;
  private dirty = false;
  private started = false;
  private done = false;
  private failure?: Error;
  private watch?: Watch;
  private timer?: ReturnType<typeof setTimeout>;
  private delay = 250;
  private readonly stop = () => this.finish();
  constructor(
    private readonly config: WatchConfig,
    private readonly signals: AbortSignal[],
  ) {}
  [Symbol.asyncIterator]() {
    return this;
  }
  next(): Promise<ReadResult> {
    if (!this.started) {
      this.started = true;
      if (this.signals.some((signal) => signal.aborted)) this.finish();
      if (!this.done) {
        this.signals.forEach((signal) =>
          signal.addEventListener("abort", this.stop, { once: true }),
        );
        this.connect();
      }
    }
    if (this.failure) return Promise.reject(this.failure);
    if (this.done) return Promise.resolve({ done: true, value: undefined });
    if (this.dirty && this.snapshot) {
      this.dirty = false;
      return Promise.resolve({
        done: false,
        value: structuredClone(this.snapshot),
      });
    }
    if (this.pending)
      return Promise.reject(new Error("An inventory read is already pending."));
    return new Promise((resolve, reject) => {
      this.pending = { resolve, reject };
    });
  }
  async return(): Promise<ReadResult> {
    this.finish();
    return { done: true, value: undefined };
  }
  private publish(snapshot: InventorySnapshot): void {
    this.snapshot = snapshot;
    if (!this.pending) {
      this.dirty = true;
      return;
    }
    const reader = this.pending;
    this.pending = undefined;
    this.dirty = false;
    reader.resolve({ done: false, value: structuredClone(snapshot) });
  }
  private finish(error?: unknown): void {
    if (this.done) return;
    this.done = true;
    if (error !== undefined)
      this.failure =
        error instanceof Error
          ? error
          : new Error("Engine watch failed.", { cause: error });
    this.signals.forEach((signal) =>
      signal.removeEventListener("abort", this.stop),
    );
    clearTimeout(this.timer);
    this.watch?.disconnect();
    this.watch = undefined;
    this.snapshot = undefined;
    if (this.failure) this.pending?.reject(this.failure);
    else this.pending?.resolve({ done: true, value: undefined });
    this.pending = undefined;
  }
  private connect(): void {
    const started = Date.now();
    const watch = new Watch(
      this.config,
      {
        onEvent: (event) => {
          if (this.done || this.watch !== watch) return;
          if (event.type === "state.initial") clearTimeout(this.timer);
          const next = reduceInventory(
            this.snapshot,
            event,
            this.config.filters,
          );
          if (next && next !== this.snapshot) this.publish(next);
        },
        onClose: (error) => {
          if (this.done || this.watch !== watch) return;
          this.watch = undefined;
          clearTimeout(this.timer);
          if (!transient(error)) {
            this.finish(error);
            return;
          }
          if (this.snapshot && !this.snapshot.stale)
            this.publish({ ...this.snapshot, stale: true });
          if (Date.now() - started > 30000) this.delay = 250;
          this.timer = setTimeout(
            () => this.connect(),
            this.delay * (0.75 + Math.random() / 2),
          );
          this.delay = Math.min(this.delay * 2, 10000);
        },
      },
      true,
    );
    this.watch = watch;
    this.timer = setTimeout(
      () =>
        watch.disconnect(
          new DOMException(
            "Initial Engine snapshot timed out.",
            "TimeoutError",
          ),
        ),
      15000,
    );
    void watch.connect().catch((error: unknown) => watch.disconnect(error));
  }
}

/** Follow the latest complete inventory. Breaking the loop closes the watch. */
export function watchInventory(
  config: WatchConfig & InventoryWatchOptions,
): AsyncIterableIterator<InventorySnapshot> {
  return new InventoryIterator(
    { ...config, filters: structuredClone(config.filters) },
    [config.signal, config.client?.closedSignal].filter(
      (signal) => signal !== undefined,
    ),
  );
}
