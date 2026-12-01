const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { User } = require('../models');
const { signToken, currentUser } = require('../middleware/auth');

const WEEK = 7 * 24 * 60 * 60 * 1000;

// Brute-force protection: max 20 failed login/sign-up attempts per IP every 15 minutes.
// Successful requests don't count, so classmates on one network don't block each other.
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait 15 minutes and try again.' },
});

// Read { username, password } from the request body as strings.
// Usernames are lowercased, so "Alice" and "alice" are the same account.
const credentials = (body = {}) => ({
  username: String(body.username ?? '').trim().toLowerCase(),
  password: String(body.password ?? ''),
});

// Log the user in: put a signed JWT in an httpOnly cookie (JS can't read it)
function sendLogin(res, user) {
  res.cookie('token', signToken(user), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: WEEK,
  });
  res.json(user); // the model's toJSON() hides the password hash
}

// POST /api/auth/register - create an account and log in
// (validation and password hashing happen in the User model)
router.post('/register', limiter, async (req, res) => {
  const user = await User.create(credentials(req.body));
  res.status(201);
  sendLogin(res, user);
});

// POST /api/auth/login
router.post('/login', limiter, async (req, res) => {
  const { username, password } = credentials(req.body);
  const user = await User.findOne({ where: { username } });
  if (!user || !(await user.checkPassword(password))) {
    return res.status(401).json({ error: 'Wrong username or password' });
  }
  sendLogin(res, user);
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ ok: true });
});

// GET /api/auth/me - who is logged in? (null for guests)
router.get('/me', (req, res) => {
  res.json(currentUser(req));
});

module.exports = router;
