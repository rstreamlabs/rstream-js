// See LICENSE file in the project root for license information.

import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { build } from "esbuild";

const host = "127.0.0.1:4173";
const html = await readFile(new URL("index.html", import.meta.url));
const { outputFiles } = await build({
  entryPoints: ["client.mjs"],
  bundle: true,
  write: false,
  platform: "browser",
});
createServer((request, response) => {
  if (
    request.headers.host !== host ||
    request.method !== "GET" ||
    !["/", "/client.js"].includes(request.url)
  ) {
    response.writeHead(404).end();
    return;
  }
  const page = request.url === "/";
  response.writeHead(200, {
    "Content-Type": page ? "text/html; charset=utf-8" : "text/javascript",
    "Cache-Control": "no-store",
    "Content-Security-Policy":
      "default-src 'none'; script-src 'self'; connect-src ws://127.0.0.1:8080; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(page ? html : outputFiles[0].contents);
}).listen(4173, "127.0.0.1", () => console.log("http://" + host));
