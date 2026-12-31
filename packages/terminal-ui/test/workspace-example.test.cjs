// See LICENSE file in the project root for license information.

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { build } = require("esbuild");
const { chromium } = require("playwright-core");

const root = path.join(__dirname, "..");

test("the README uses the tested workspace example", () => {
  const readme = readFileSync(path.join(root, "README.md"), "utf8");
  const example = readFileSync(
    path.join(root, "examples/workspace.tsx"),
    "utf8",
  );
  assert.ok(readme.includes(example.trim()));
});

test("the workspace example preserves the authorized browser transport", async (t) => {
  const bundle = await build({
    stdin: {
      resolveDir: root,
      loader: "tsx",
      contents: `
        import { createRoot } from "react-dom/client";
        import { TerminalWorkspace } from "./examples/workspace";
        createRoot(document.getElementById("root")).render(<TerminalWorkspace />);
      `,
    },
    jsx: "automatic",
    bundle: true,
    write: false,
    outdir: "dist",
  });
  const script = bundle.outputFiles.find((file) =>
    file.path.endsWith(".js"),
  ).text;
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.addInitScript(() => {
    window.attempts = [];
    function capture(transport) {
      return class {
        constructor(url) {
          window.attempts.push({ transport, url: String(url) });
          throw new Error("Stop before opening a network connection.");
        }
      };
    }
    window.WebTransport = capture("webtransport");
    window.WebSocket = capture("websocket");
    window.alert = () => {
      window.rejected = true;
    };
  });
  const origin = "http://127.0.0.1";
  await page.route(origin + "/", (route) =>
    route.fulfill({ contentType: "text/html", body: '<div id="root"></div>' }),
  );
  for (const [transport, scheme, status] of [
    ["websocket", "wss", 200],
    ["webtransport", "https", 200],
    ["plain", "wss", 200],
    ["websocket", "wss", 403],
  ]) {
    const url = scheme + "://terminal.invalid/exec?rstream.token=test";
    await page.route(
      origin + "/api/terminal/session",
      (route) => route.fulfill({ status, json: { url, transport } }),
      { times: 1 },
    );
    await page.goto(origin);
    await page.addScriptTag({ content: script });
    await page.waitForFunction(() => window.rejected || window.attempts.length);
    const attempts = await page.evaluate(() => window.attempts);
    const allowed = status === 200 && transport !== "plain";
    assert.deepEqual(attempts, allowed ? [{ transport, url }] : [], transport);
  }
});
