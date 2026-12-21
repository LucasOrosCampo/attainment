import type { Identity } from "@attainment/core/identity";

export function localIdentity(origin: URL) {
  return (request: Request): Identity | null => {
    const caller = request.headers.get("origin");
    if (request.headers.get("host") !== origin.host || (caller !== null && caller !== origin.origin)) {
      return null;
    }
    return { provider: "local", subject: "owner" };
  };
}
