import { drizzle } from "drizzle-orm/d1";
import { createApi } from "./api.ts";

// Only deploy behind Sites, which supplies the authenticated visitor header.
export default {
  fetch(request: Request, env: { DB: D1Database }) {
    const api = createApi(drizzle(env.DB), req => {
      const subject = req.headers.get("oai-authenticated-user-id");
      return subject ? { provider: "sites", subject } : null;
    });
    return api.fetch(request);
  },
};
