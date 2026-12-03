import type { NextFunction, Request, RequestHandler, Response } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";
import * as db from "./db";
import type { AuthUser } from "./types";

export type Verify = (token: string) => Promise<AuthUser | null>;

export function firebaseVerify(project: string): Verify {
  const keys = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
  return async (token) => {
    const { payload } = await jwtVerify(token, keys, { issuer: `https://securetoken.google.com/${project}`, audience: project });
    return typeof payload.email === "string" ? { email: payload.email.toLowerCase(), uid: String(payload.sub) } : null;
  };
}

/** Reads the ID token the frontend sends and sets req.user. Never rejects on its own. */
export const authenticate = (verify: Verify): RequestHandler => async (req, _res, next) => {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (token) {
    try {
      req.user = (await verify(token)) ?? undefined;
    } catch {
      // invalid or expired token: treat as anonymous
    }
  }
  next();
};

export async function isAdmin(req: Request<any, any, any, any>): Promise<boolean> {
  if (!req.user) return false;
  if (req.isAdmin === undefined) {
    const user = await db.findOne("users", "lower(doc->>'email') = $1", [req.user.email]);
    req.isAdmin = user?.role === "admin";
  }
  return req.isAdmin;
}

export const requireUser = (req: Request<any, any, any, any>, res: Response, next: NextFunction) => {
  if (!req.user) return void res.status(401).send({ error: "Please log in" });
  next();
};

export async function requireAdmin(req: Request<any, any, any, any>, res: Response, next: NextFunction) {
  if (!req.user) return void res.status(401).send({ error: "Please log in" });
  if (!(await isAdmin(req))) return void res.status(403).send({ error: "Admins only" });
  next();
}

/** The signed-in user may act on their own email; admins may act on anyone's. */
export const requireSelf = (getEmail: (req: Request<any, any, any, any>) => unknown) =>
  async (req: Request<any, any, any, any>, res: Response, next: NextFunction) => {
    if (!req.user) return void res.status(401).send({ error: "Please log in" });
    if (String(getEmail(req) || "").toLowerCase() === req.user.email || (await isAdmin(req))) return next();
    res.status(403).send({ error: "Not allowed" });
  };
