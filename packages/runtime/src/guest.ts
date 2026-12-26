// See LICENSE file in the project root for license information.

import { RuntimeError } from "./errors";
import type { CreateTunnelOptions } from "./types";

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
    new RuntimeError("Choose one guest method on a published HTTP tunnel.", {
      code: "ERR_RSTREAM_INVALID_TUNNEL",
    });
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
  const names = [
    "emails",
    "emailDomains",
    "googleWorkspace",
    "githubOrg",
    "microsoftTenant",
    "password",
    "until",
  ];
  if (
    Object.entries(guest).some(
      ([key, value]) =>
        !names.includes(key) ||
        (key === "emails" || key === "emailDomains"
          ? !Array.isArray(value) ||
            !value.length ||
            value.some((s: unknown) => typeof s !== "string" || !s.trim())
          : typeof value !== "string" || !value.trim()),
    )
  )
    throw invalid();
  const choices = [
    guest.emails?.length || guest.emailDomains?.length ? "email" : "",
    guest.googleWorkspace ? "google_workspace" : "",
    guest.githubOrg ? "github_org" : "",
    guest.microsoftTenant ? "microsoft_tenant" : "",
    guest.password ? "password" : "",
  ].filter(Boolean);
  if (
    choices.length !== 1 ||
    (guest.until !== undefined && !(Date.parse(guest.until) > Date.now()))
  )
    throw invalid();
  if (!methods?.includes(choices[0] ?? ""))
    throw new RuntimeError(
      "This engine does not advertise the requested guest method.",
      { code: "ERR_RSTREAM_UNSUPPORTED_TUNNEL" },
    );
  return { guest, method: choices[0] };
}
