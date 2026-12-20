import { createRemoteJWKSet } from "jose";
import { z } from "zod";
import { cloudIdentity } from "./auth.ts";
import { start } from "./node.ts";

const httpsUrl = z.url({ protocol: /^https$/ });
const config = z.object({
  OIDC_ISSUER: httpsUrl,
  OIDC_AUDIENCE: z.string().trim().min(1),
  OIDC_JWKS_URL: httpsUrl,
  DATA_DIR: z.string().trim().min(1),
}).parse(process.env);

const keys = createRemoteJWKSet(new URL(config.OIDC_JWKS_URL));
await start("0.0.0.0", config.DATA_DIR, cloudIdentity(config.OIDC_ISSUER, config.OIDC_AUDIENCE, keys));
