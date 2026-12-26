// See LICENSE file in the project root for license information.

import { guestBoundsSchema } from "@rstreamlabs/rstream/auth-token";
import { RuntimeError } from "./errors";
import type { CreateTunnelOptions } from "./types";
import type { GuestAccess } from "./types";

function validGuestPassword(value: unknown) {
  return (
    typeof value === "string" &&
    Buffer.byteLength(value, "utf8") <= 256 &&
    !value.includes("\0") &&
    !/[\r\n\p{Surrogate}]/u.test(value) &&
    Array.from(value.trim()).length >= 16 &&
    new Set(value.toLowerCase()).size >= 6
  );
}

function guestMethod(guest: GuestAccess) {
  if (guest.githubOrg) return "github_org";
  if (guest.googleWorkspace) return "google_workspace";
  if (guest.microsoftTenant) return "microsoft_tenant";
  if (guest.password) return "password";
  return "email";
}

export function verifiedGuest(
  options: CreateTunnelOptions,
  methods?: readonly string[],
) {
  const guest = options.auth?.guest;
  if ("guestAuth" in options && options.guestAuth !== undefined)
    throw new RuntimeError(
      "The guest summary cannot be used to publish a tunnel.",
      { code: "ERR_RSTREAM_INVALID_TUNNEL" },
    );
  if (guest === undefined) return;
  const invalid = () =>
    new RuntimeError(
      "Choose one guest method with a valid audience and an optional future RFC 3339 deadline on a published HTTP tunnel.",
      {
        code: "ERR_RSTREAM_INVALID_TUNNEL",
      },
    );
  if (
    !guest ||
    options.protocol !== "http" ||
    options.publish === false ||
    options.rstreamAuth ||
    options.auth?.rstream ||
    options.mtlsAuth ||
    options.tlsMode === "passthrough" ||
    (options.auth?.token !== undefined &&
      options.tokenAuth !== undefined &&
      options.auth.token !== options.tokenAuth)
  )
    throw invalid();
  const { password, ...audience } = guest;
  if (password !== undefined && !validGuestPassword(password)) throw invalid();
  const result = guestBoundsSchema.safeParse(
    password === undefined ? audience : { ...audience, password: true },
  );
  if (
    !result.success ||
    (result.data.until && !(Date.parse(result.data.until) > Date.now()))
  )
    throw invalid();
  const method = guestMethod(guest);
  if (!methods?.includes(method))
    throw new RuntimeError(
      "This engine does not advertise the requested guest method.",
      { code: "ERR_RSTREAM_UNSUPPORTED_TUNNEL" },
    );
  return { guest, method };
}
