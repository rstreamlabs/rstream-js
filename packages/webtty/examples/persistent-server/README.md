# WebTTY sessions on a persistent server

Two browsers run the same command against one local server. Each browser
generates its own signing key and exports only a public history. Both
sessions require X-Wing. A browser with native ML-DSA signing uses a
composite signature. A browser with only ECDSA signing uses P-384 and
still verifies the composite signature on the server history.

## Local setup

Use an isolated development account on a Unix host with a current
rstream CLI, Node.js and two browsers. The test listener accepts commands
from the enrolled browsers with the privileges of that account. Keep
the listener on loopback. Do not expose it through a proxy or tunnel.

[Build the SDK](https://github.com/rstreamlabs/rstream-js/blob/main/docs/000-building-from-source.md)
and run these commands from this example directory.

```sh
npm install
npm start
```

Open <http://127.0.0.1:4173> in both browsers. Save the two public
exports as `first.pub.json` and `second.pub.json` outside the repository.
Leave both tabs open. Reloading a tab replaces its keys. The public
histories expire after one hour.

## Server enrollment

In another shell in this example directory, set `work` to the absolute
path of the directory containing the exports. Set `first_pin` and
`second_pin` to the fingerprints displayed in the respective tabs.
The approval command verifies both histories and binds each client to
the signature type of its enrolled key.

```sh
umask 077
node approve.mjs "$work/first.pub.json" "$first_pin" \
  "$work/second.pub.json" "$second_pin" > "$work/clients.json"
cd "$work"
rstream webtty identity keyring create --file server.json --valid-for 2h \
  --signing mldsa65-ecdsa-p384-sha512,ecdsa-p384-sha384
rstream webtty identity keyring public --file server.json > server.pub.json
rstream webtty identity keyring fingerprint --file server.json
rstream webtty server --listen 127.0.0.1:8080 --allow-unauthenticated \
  --allowed-origin http://127.0.0.1:4173 --key-exchange required \
  --keyring server.json --authorized-client-keyring clients.json
```

The local listener omits the transport token. It still requires a proof
from an enrolled browser. Keep `server.json` private.

## Session results

Select `server.pub.json` in each browser and copy the trusted fingerprint
from the server console. Run the test command in both tabs. Each command
waits two seconds and prints `ok`. Start both within two seconds to
overlap the sessions. Compare the verified server ID and authentication
algorithm across tabs.

Enable **Require hybrid authentication** and repeat. A browser enrolled
with ECDSA alone must fail before command execution. A failed attempt
adds no verified session to the list.

Stop both listeners, close the tabs and remove the temporary enrollment
files when finished.
