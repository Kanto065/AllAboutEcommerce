const { createRemoteJWKSet, jwtVerify } = require("jose");
const db = require("./db");

const PROJECT = process.env.FIREBASE_PROJECT_ID;
const JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
);

// Reads the Firebase ID token the frontend sends and sets req.user. Never rejects on its own.
async function authenticate(req, res, next) {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (token) {
    try {
      const { payload } = await jwtVerify(token, JWKS, {
        issuer: `https://securetoken.google.com/${PROJECT}`,
        audience: PROJECT,
      });
      if (payload.email) req.user = { email: payload.email.toLowerCase(), uid: payload.sub };
    } catch {
      // invalid or expired token: treat as anonymous
    }
  }
  next();
}

async function isAdmin(req) {
  if (!req.user) return false;
  if (req.isAdmin === undefined) {
    const user = await db.findOne("users", "lower(doc->>'email') = $1", [req.user.email]);
    req.isAdmin = user?.role === "admin";
  }
  return req.isAdmin;
}

const requireUser = (req, res, next) =>
  req.user ? next() : res.status(401).send({ error: "Please log in" });

async function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).send({ error: "Please log in" });
  if (!(await isAdmin(req))) return res.status(403).send({ error: "Admins only" });
  next();
}

// The signed-in user may act on their own email; admins may act on anyone's.
const requireSelf = (getEmail) => async (req, res, next) => {
  if (!req.user) return res.status(401).send({ error: "Please log in" });
  if (String(getEmail(req) || "").toLowerCase() === req.user.email || (await isAdmin(req))) return next();
  res.status(403).send({ error: "Not allowed" });
};

module.exports = { authenticate, isAdmin, requireUser, requireAdmin, requireSelf };
