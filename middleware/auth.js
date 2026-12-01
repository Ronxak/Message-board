const crypto = require('crypto');
const jwt = require('jsonwebtoken');

// Set JWT_SECRET in production. Without it, a random secret is generated on
// each start (still secure, but everyone is logged out when the server restarts).
const SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

const signToken = (user) =>
  jwt.sign({ id: user.id, username: user.username }, SECRET, { expiresIn: '7d' });

// Reads the logged-in user from the JWT in the "token" cookie (null if missing/invalid)
function currentUser(req) {
  try {
    const { id, username } = jwt.verify(req.cookies.token, SECRET, { algorithms: ['HS256'] });
    return { id, username };
  } catch {
    return null;
  }
}

// Protects routes: only logged-in users get through, as req.user
function requireAuth(req, res, next) {
  req.user = currentUser(req);
  if (!req.user) return res.status(401).json({ error: 'Please log in first' });
  next();
}

module.exports = { signToken, currentUser, requireAuth };
