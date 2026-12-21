import type { Identity } from "@attainment/core/identity";

// Only trust this header behind the Sites authentication boundary.
export function sitesIdentity(request: Request): Identity | null {
  const subject = request.headers.get("oai-authenticated-user-id");
  return subject ? { provider: "sites", subject } : null;
}
