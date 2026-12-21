import { createRemoteJWKSet } from "jose";
import { cloudIdentity } from "@attainment/infrastructure/oidc";
import { start } from "@attainment/node";
import { cloudConfig } from "./config.ts";

const config = cloudConfig.parse(process.env);
const keys = createRemoteJWKSet(new URL(config.OIDC_JWKS_URL));
const identify = cloudIdentity(config.OIDC_ISSUER, config.OIDC_AUDIENCE, keys);
await start("0.0.0.0", config.PORT, config.DATA_DIR, identify);
