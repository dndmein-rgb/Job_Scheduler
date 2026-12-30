import type { Logger } from "pino";
import type { AuthContext } from "../middlewares/auth.middleware.js";

declare global {
  namespace Express {
    interface Request {
      log?: Logger;
      auth?: AuthContext;
    }
  }
}

export {};