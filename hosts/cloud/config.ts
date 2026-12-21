import { z } from "zod";
import { portSchema } from "@attainment/node";

const httpsUrl = z.url({ protocol: /^https$/ });
export const cloudConfig = z.object({
  PORT: portSchema,
  OIDC_ISSUER: httpsUrl,
  OIDC_AUDIENCE: z.string().trim().min(1),
  OIDC_JWKS_URL: httpsUrl,
  DATA_DIR: z.string().trim().min(1),
});
