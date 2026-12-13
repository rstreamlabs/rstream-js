# Write and read a file through a WebTTY sidecar

This Node.js example writes `codex-note.txt` at the root of a WebTTY WebDAV
sidecar, lists the directory and reads the file through both text and streaming
methods. Use a disposable writable export. The write overwrites an existing
file of the same name.

Use an authorized HTTPS endpoint with a writable WebDAV sidecar at `/fs`.
If the endpoint advertises another `fs_path`, pass it as `fsPath` in the
sample. See [Add a filesystem sidecar](https://rstream.io/docs/webtty/quickstart#add-a-filesystem-sidecar).

The example uses the WebTTY package two directories above it. If you cloned
the repository, [build the SDK](https://github.com/rstreamlabs/rstream-js/blob/main/docs/000-building-from-source.md)
first. From the example directory, copy the environment file.

```sh
cp .env.local.example .env.local
```

Set `RSTREAM_WEBTTY_URL` in `.env.local` to the authorized URL, then run the sample.

```sh
npm install
npm start
```

Expect the listing to contain `codex-note.txt` and both reads to print
`written through rstream WebTTY`. The process exits after the reads. Delete
the sample file from the export and remove the local credential file.
