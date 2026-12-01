const crypto = require('crypto');
const jwt = require('jsonwebtoken');

// Set JWT_SECRET in production. Without it, a random secret is generated on
// each start (still secure, but everyone is logged out when the server restarts).
const SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

const signToken = (user) =>
  jwt.sign({ id: user.id, username: user.username }, SECRET, { expiresIn: '7d' });

// Protects routes: verifies the JWT in the "token" cookie and sets req.user
function requireAuth(req, res, next) {
  try {
    req.user = jwt.verify(req.cookies.token, SECRET, { algorithms: ['HS256'] });
  } catch {
    return res.status(401).json({ error: 'Please log in first' });
  }
  next();
}

module.exports = { signToken, requireAuth };
