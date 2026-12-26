// See LICENSE file in the project root for license information.

const assert = require("node:assert/strict");
const test = require("node:test");

const engineOpenApiDocument = require("../dist/openapi.js").engineOpenApiDocument;

test("the built OpenAPI export matches the native Engine snapshot", () => {
  const snapshot = require("../src/engine-openapi.json");
  assert.deepEqual(engineOpenApiDocument, snapshot);
});

test("engineOpenApiDocument exposes the engine automation contract", () => {
  assert.equal(engineOpenApiDocument.openapi, "3.1.0");
  const probe = engineOpenApiDocument.paths["/api/auth"].get;
  assert.ok(probe.responses["204"]);
  assert.deepEqual(probe.security, [{ bearerAuth: [] }, { mutualTLS: [] }]);
  assert.ok(engineOpenApiDocument.paths["/api/clients"]);
  assert.ok(engineOpenApiDocument.paths["/.well-known/rstream/engine"]);
  assert.ok(engineOpenApiDocument.paths["/api/turn-server/credentials"]);
  assert.equal(engineOpenApiDocument.components.securitySchemes.mutualTLS.type, "mutualTLS");
  assert.ok(engineOpenApiDocument.paths["/api/tunnels"]);
  assert.ok(engineOpenApiDocument.paths["/api/sse"]);
  assert.ok(engineOpenApiDocument.paths["/api/websocket"]);
  assert.ok(engineOpenApiDocument["x-rstream-permissions"]);
  assert.ok(engineOpenApiDocument["x-rstream-use-case-permissions"]);
});

test("native Engine OpenAPI preserves the published operation identifiers", () => {
  for (const [path, method, operationId] of [
    ["/.well-known/rstream/engine", "get", "get_engine_discovery"],
    ["/api/turn-server/credentials", "post", "create_engine_turn_credentials"],
    ["/api/openapi.json", "get", "get_engine_openapi"],
    ["/api/auth", "get", "verify_engine_credentials"],
    ["/api/clients", "get", "list_engine_clients"],
    ["/api/tunnels", "get", "list_engine_tunnels"],
    ["/api/sse", "get", "watch_engine_events_sse"],
    ["/api/websocket", "get", "watch_engine_events_websocket"],
  ]) {
    assert.equal(engineOpenApiDocument.paths[path][method].operationId, operationId);
  }
});

test("engine OpenAPI WebTTY use cases separate tunnel and managed workflows", () => {
  const permissions = engineOpenApiDocument["x-rstream-permissions"];
  const useCases = engineOpenApiDocument["x-rstream-use-case-permissions"];
  const tunnelWebTTY = useCases["run-tunnel-webtty"];
  assert.ok(permissions["webtty.sessions.read-only"]);
  assert.ok(permissions["webtty.sessions.read-write"]);
  assert.ok(permissions["webtty.logs.read-only"]);
  assert.equal(
    permissions["webtty.sessions.read-only"].description,
    "List managed WebTTY sessions, participants, replay state, and join as a spectator.",
  );
  assert.equal(
    permissions["webtty.sessions.read-write"].description,
    "Create managed WebTTY sessions and coordinate control requests for active sessions.",
  );
  assert.equal(
    permissions["webtty.logs.read-only"].name,
    "WebTTY Session Logs: Read-Only",
  );
  assert.equal(
    permissions["webtty.logs.read-only"].description,
    "Read managed WebTTY session logs. End-to-end encrypted content still requires trusted local key material.",
  );
  assert.deepEqual(
    permissions["webtty.logs.read-only"].rules.map((rule) => rule.resource),
    ["engine.webtty.sessions", "engine.webtty.logs"],
  );
  assert.equal(useCases["operate-webtty"], undefined);
  assert.equal(permissions["webtty.sessions.attach"], undefined);
  assert.equal(permissions["webtty.sessions.control"], undefined);
  assert.equal(permissions["webtty.sessions.terminate"], undefined);
  assert.equal(permissions["webtty.logs.decrypt"], undefined);
  assert.equal(permissions["webtty.logs.payload_read"], undefined);
  for (const [id, permission] of Object.entries(permissions)) {
    if (!id.startsWith("webtty.")) continue;
    for (const rule of permission.rules ?? []) {
      const actions = Array.isArray(rule.action) ? rule.action : [rule.action];
      assert.equal(
        actions.some((action) =>
          /(?:attach|control|terminate|decrypt|payload)/.test(action),
        ),
        false,
      );
    }
  }
  assert.ok(tunnelWebTTY.includes("tunnels.resources.read-only"));
  assert.ok(tunnelWebTTY.includes("tunnels.tunnels.create-delete"));
  assert.ok(tunnelWebTTY.includes("tunnels.streams.create-delete"));
  assert.equal(tunnelWebTTY.includes("webtty.sessions.read-write"), false);
  assert.equal(tunnelWebTTY.includes("webtty.logs.read-only"), false);
  assert.deepEqual(useCases["join-managed-webtty"], [
    "webtty.sessions.read-only",
  ]);
  assert.deepEqual(useCases["control-managed-webtty"], [
    "webtty.sessions.read-write",
  ]);
  assert.deepEqual(useCases["read-managed-webtty-recordings"], [
    "webtty.logs.read-only",
  ]);
});

test("engine operations expose backend rules for scope selection", () => {
  for (const path of [
    "/api/clients",
    "/api/tunnels",
    "/api/sse",
    "/api/websocket",
  ]) {
    const operation = engineOpenApiDocument.paths[path].get;
    assert.ok(operation["x-rstream-required-rules"]);
  }
});

test("client and tunnel inventories expose symmetric list scope contracts", () => {
  for (const category of ["clients", "tunnels"]) {
    const operation = engineOpenApiDocument.paths[`/api/${category}`].get;
    assert.equal(operation["x-rstream-token-scope"], `resources.tunnels.scopes.${category}.list`);
    assert.equal(operation["x-rstream-token-metadata-scope"], undefined);
    assert.deepEqual(operation["x-rstream-required-rules"], [{ resource: ["engine.tunnels", "engine.streams"], action: "read" }]);
    const schema = engineOpenApiDocument.components.schemas[category === "clients" ? "Client" : "TunnelListItem"];
    assert.deepEqual(schema.required ?? [], []);
  }
});

test("the native Engine contract limits query tokens to watch operations", () => {
  assert.equal(engineOpenApiDocument.components.securitySchemes.queryToken.in, "query");
  const paths = Object.entries(engineOpenApiDocument.paths).flatMap(([path, item]) =>
    Object.values(item)
      .filter((operation) => operation.security?.some((policy) => "queryToken" in policy))
      .map(() => path),
  );
  assert.deepEqual(paths.sort(), ["/api/sse", "/api/websocket"]);
  for (const path of ["/api/clients", "/api/tunnels"]) {
    assert.deepEqual(engineOpenApiDocument.paths[path].get.security, [
      { bearerAuth: [] },
      { mutualTLS: [] },
    ]);
  }
});

test("engine OpenAPI includes the native health and managed session operations", () => {
  for (const path of ["/api/health/live", "/api/health/ready", "/api/webtty/sessions"]) {
    assert.ok(engineOpenApiDocument.paths[path]?.get, path);
  }
  assert.equal(
    engineOpenApiDocument.paths["/api/turn-server/credentials"].post
      .responses["400"].content["application/json"].schema.$ref,
    "#/components/schemas/ApiError",
  );
});

test("engine list and watch operations document JSON params", () => {
  for (const path of [
    "/api/clients",
    "/api/tunnels",
    "/api/sse",
    "/api/websocket",
  ]) {
    const operation = engineOpenApiDocument.paths[path].get;
    const params = operation.parameters ?? [];
    const queryParams = params.map((param) => {
      if (param.$ref) {
        const name = param.$ref.split("/").at(-1);
        return engineOpenApiDocument.components.parameters[name];
      }
      return param;
    });
    assert.ok(queryParams.some((param) => param.name === "params"));
  }
  assert.ok(engineOpenApiDocument.components.schemas.WatchParams);
});

test("the CLI update notice is optional and confined to watch subscriptions", () => {
  const { components, paths } = engineOpenApiDocument;
  const header = components.parameters.CLIUpdate;
  assert.equal(header.name, "Rstream-CLI-Update");
  assert.equal(header.in, "header");
  assert.equal(header.required, false);
  assert.equal(components.schemas.InitialState.properties.update.type, "string");
  assert.ok(!components.schemas.InitialState.required.includes("update"));
  const subscriptions = Object.entries(paths)
    .filter(([, path]) =>
      path.get?.parameters?.some((parameter) => parameter.$ref === "#/components/parameters/CLIUpdate"),
    )
    .map(([path]) => path);
  assert.deepEqual(subscriptions.sort(), ["/api/sse", "/api/websocket"]);
});
