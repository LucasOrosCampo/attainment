import { errors, jwtVerify, type JWTVerifyGetKey } from "jose";
import type { Identity } from "@attainment/core/identity";

export function cloudIdentity(issuer: string, audience: string, keys: JWTVerifyGetKey) {
  return async (request: Request): Promise<Identity | null> => {
    const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return null;
    try {
      const { payload } = await jwtVerify(token, keys, {
        issuer, audience, algorithms: ["RS256", "ES256"], requiredClaims: ["sub", "exp"],
      });
      return typeof payload.sub === "string" && payload.sub
        ? { provider: issuer, subject: payload.sub }
        : null;
    } catch (error) {
      if (error instanceof errors.JOSEError) return null;
      throw error;
    }
  };
}
