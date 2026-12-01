const path = require('path');

// Load settings from .env if that file exists (see .env.example)
try {
  process.loadEnvFile(path.join(__dirname, '.env'));
} catch {}

const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { sequelize } = require('./models');
const logger = require('./middleware/logger');

const app = express();

// ---------- middleware ----------
// Security headers (Content-Security-Policy, X-Frame-Options, ...).
// upgradeInsecureRequests is off so the app also works on plain http://localhost.
app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }));
app.use(express.json({ limit: '10kb' })); // parse JSON bodies, reject huge ones
app.use(cookieParser());
if (process.env.NODE_ENV !== 'test') app.use('/api', logger);
app.use(express.static(path.join(__dirname, 'public'))); // frontend

// ---------- routes ----------
// GET /api/health - is the server up and the database reachable?
app.get('/api/health', async (req, res) => {
  await sequelize.authenticate();
  res.json({ status: 'ok', database: 'connected', uptimeSeconds: Math.round(process.uptime()) });
});
app.use('/api/auth', require('./routes/auth'));
app.use('/api/posts', require('./routes/posts'));
app.use('/api/stats', require('./routes/stats'));

// Unknown API route -> JSON 404
app.use('/api', (req, res) => res.status(404).json({ error: 'Route not found' }));

// Error handler: validation errors -> 400/409, anything unexpected -> 500
app.use((err, req, res, next) => {
  if (err.name === 'SequelizeValidationError') {
    return res.status(400).json({ error: err.errors[0].message });
  }
  if (err.name === 'SequelizeUniqueConstraintError') {
    return res.status(409).json({ error: err.errors[0].message });
  }
  if (!err.expose) console.error(err);
  res.status(err.status || 500).json({ error: err.expose ? err.message : 'Something went wrong' });
});

// Start the server (only when run directly - the tests import the app instead)
if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  sequelize.sync().then(() => {
    app.listen(PORT, () => console.log(`Message board running at http://localhost:${PORT}`));
  });
}

module.exports = app;
