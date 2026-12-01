const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { User } = require('../models');
const { signToken, requireAuth } = require('../middleware/auth');

const WEEK = 7 * 24 * 60 * 60 * 1000;

// Read { username, password } from the request body as strings
const credentials = (body = {}) => ({
  username: String(body.username ?? '').trim(),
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
  res.json({ id: user.id, username: user.username });
}

// POST /api/auth/register - create an account and log in
router.post('/register', async (req, res) => {
  const { username, password } = credentials(req.body);
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ username, passwordHash });
  res.status(201);
  sendLogin(res, user);
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { username, password } = credentials(req.body);
  const user = await User.findOne({ where: { username } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: 'Wrong username or password' });
  }
  sendLogin(res, user);
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ ok: true });
});

// GET /api/auth/me - who is logged in?
router.get('/me', requireAuth, (req, res) => {
  res.json({ id: req.user.id, username: req.user.username });
});

module.exports = router;
