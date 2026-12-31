---
"@rstreamlabs/terminal-ui": patch
---

The React workspace example now accepts WebTransport endpoints returned by the browser SDK guide's session handler. Previously, a valid WebTransport response produced an authorization error before the tab could connect.
