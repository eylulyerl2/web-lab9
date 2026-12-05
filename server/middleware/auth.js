import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { User } from '../models/User.js';

// Every authentication failure gets the same generic answer, so the client cannot learn
// whether the token was missing, malformed, tampered with or expired.
function sendUnauthorized(res) {
  res.set('WWW-Authenticate', 'Bearer');
  return res.status(401).json({ error: 'Authentication required.' });
}

// Reads "Authorization: Bearer <token>", verifies the token, loads the user and puts it on req.user.
// Everything that is the client's fault is a 401; any other error (for example the database) goes to next(err).
export async function requireAuth(req, res, next) {
  const header = req.get('Authorization') ?? '';
  const [scheme, token, extra] = header.split(' ');
  if (scheme !== 'Bearer' || !token || extra !== undefined) {
    return sendUnauthorized(res);
  }

  let payload;
  try {
    // algorithms is pinned, so a token that claims another algorithm (for example "none") is refused.
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    // JsonWebTokenError covers malformed and tampered tokens; TokenExpiredError is a subclass of it.
    if (err instanceof jwt.JsonWebTokenError) {
      return sendUnauthorized(res);
    }
    return next(err);
  }

  if (typeof payload.sub !== 'string' || !mongoose.isObjectIdOrHexString(payload.sub)) {
    return sendUnauthorized(res);
  }

  let user;
  try {
    user = await User.findById(payload.sub);
  } catch (err) {
    // A database problem is not the client's fault: it must end as a 500, not a 401.
    return next(err);
  }

  // A valid token whose user no longer exists is refused too.
  if (!user) {
    return sendUnauthorized(res);
  }

  // The role comes from the database, not from the token, so a changed role takes effect at once.
  req.user = user;
  next();
}

// Returns a middleware that only lets users with one of the given roles through.
// It must run after requireAuth, which sets req.user. A logged-in user with another role gets 403:
// we know who they are (so not 401), they are just not allowed to do this.
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      // A programming mistake (requireAuth is missing before this middleware), not the client's fault.
      return next(new Error('requireRole must run after requireAuth'));
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to do this.' });
    }
    next();
  };
}