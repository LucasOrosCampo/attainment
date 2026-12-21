import { composeApi } from "@attainment/hosts";
import { d1Repositories } from "@attainment/infrastructure/d1";
import { sitesIdentity } from "@attainment/infrastructure/sites";

export default {
  fetch(request: Request, env: { DB: D1Database }) {
    return composeApi(d1Repositories(env.DB), sitesIdentity).fetch(request);
  },
};
