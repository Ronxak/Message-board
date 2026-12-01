# Message Board

A full stack social board. Users sign up, log in, write posts, reply to each other, search, and see live board stats with a top-posters leaderboard.

**Stack:** Node.js, Express 5, Sequelize ORM, SQLite, JWT authentication (bcrypt + httpOnly cookie), Helmet, plain HTML/CSS/JavaScript frontend (no framework, no build step).

## Features

**Frontend**
- Responsive design with light and dark mode (follows the system, with a toggle button)
- Log in / sign up card, live character counter, Ctrl/⌘ + Enter to post
- Inline post editing, two-click delete confirmation, toast notifications
- Search posts, click any username to see only their posts
- Live stats (members, posts, comments; refreshed every 30 seconds) and a top-posters leaderboard
- Colorful generated avatars and relative timestamps ("5 minutes ago")

**Backend**
- REST API with 12 Express routes
- JWT authentication in an httpOnly cookie, passwords hashed with bcrypt
- Authorization: only authors can edit or delete their posts; post authors can moderate comments
- Sequelize ORM with 3 related tables, validation, a model hook, a virtual field and a GROUP BY aggregate query
- Security: Helmet security headers, rate limiting on log in / sign up, JSON body size limit, XSS-safe rendering
- Custom request-logging middleware, central error handler, health-check route
- Seed script with demo data and an automated test suite (`node:test`)

## Getting started

Requires Node.js 20.17 or newer.

```bash
npm install
npm run seed   # optional: demo users, posts and comments
npm start
```

Then open http://localhost:3000. The SQLite database (`database.sqlite`) and its tables are created automatically.

After seeding, you can log in as `alice`, `bob` or `chen` with the password `password123`. (`npm run seed` deletes everything in the database first.)

Optional settings go in a `.env` file (see [`.env.example`](.env.example)):

- `PORT`: port to listen on (default `3000`)
- `JWT_SECRET`: secret used to sign login tokens. If empty or not set, a random secret is generated at startup, so users are logged out whenever the server restarts.

## Tests

```bash
npm test
```

Runs 9 API tests against a fresh in-memory database: sign up validation, log in and log out, password hashing, protected routes, post ownership, search and filtering, comment moderation, cascade deletes, stats and the health check.

## Database (3 tables)

Defined with Sequelize in [`models.js`](models.js).

| Table | Columns | Relationships |
| --- | --- | --- |
| `Users` | id, username (unique), passwordHash | has many Posts, has many Comments |
| `Posts` | id, body, UserId | belongs to a User, has many Comments |
| `Comments` | id, body, UserId, PostId | belongs to a User and a Post |

Every table also has `createdAt` and `updatedAt`. Deleting a post also deletes its comments (`ON DELETE CASCADE`).

ORM features used:

- **Validation** with custom messages (username length and characters, post and comment length)
- **Virtual field + hook**: `password` is a `VIRTUAL` field. A `beforeValidate` hook hashes it into `passwordHash`, so plain-text passwords never reach the database.
- **Instance methods**: `user.checkPassword()`, and a `toJSON()` that never sends the hash to the browser
- **Associations** with eager loading (`include`) of authors and comments
- **Operators and aggregates**: `Op.like` for search, `COUNT(...) GROUP BY` for the leaderboard

## API routes

| Method | Route | Login required | Description |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | No | Create an account and log in (rate limited) |
| POST | `/api/auth/login` | No | Log in (rate limited) |
| POST | `/api/auth/logout` | No | Log out |
| GET | `/api/auth/me` | No | The logged-in user, or `null` |
| GET | `/api/posts?search=&user=` | No | Posts with authors and comments, optionally searched or filtered by user |
| POST | `/api/posts` | Yes | Create a post |
| PUT | `/api/posts/:id` | Yes (author only) | Edit a post |
| DELETE | `/api/posts/:id` | Yes (author only) | Delete a post and its comments |
| POST | `/api/posts/:id/comments` | Yes | Comment on a post |
| DELETE | `/api/posts/:id/comments/:commentId` | Yes (comment or post author) | Delete a comment |
| GET | `/api/stats` | No | Counts of users, posts and comments, plus the top 5 posters |
| GET | `/api/health` | No | Server and database status |

Request bodies are JSON, for example `{ "username": "alice", "password": "secret123" }` or `{ "body": "Hello!" }`. Errors come back as `{ "error": "message" }` with the right status code (400, 401, 403, 404, 409, 429).

## How authentication works

1. On sign up, the username is lowercased (so `Alice` and `alice` are the same account) and the User model's hook hashes the password with bcrypt. Only the hash is stored. Passwords can be 6-72 characters, because bcrypt ignores anything after 72.
2. On log in, `user.checkPassword()` compares the password with the hash, and the server signs a JWT (valid for 7 days).
3. The JWT is sent back in an `httpOnly`, `sameSite` cookie, so browser JavaScript can't read it.
4. The `requireAuth` middleware ([`middleware/auth.js`](middleware/auth.js)) verifies the token on protected routes and sets `req.user`.
5. Edit and delete routes also check that `req.user` is the author, and respond with `403` otherwise.
6. Log in and sign up are rate limited (20 failed attempts per 15 minutes per IP) to slow down password guessing.

## Project structure

```
server.js              Express app: middleware, routes, error handler
models.js              Sequelize models (User, Post, Comment), hooks and relationships
seed.js                Demo data (npm run seed)
middleware/auth.js     JWT signing, currentUser() and requireAuth
middleware/logger.js   Logs each API request with status and response time
routes/auth.js         register, login, logout, me
routes/posts.js        posts (create, read, update, delete, search) and comments
routes/stats.js        board stats and top posters
public/                frontend: index.html, style.css, app.js, theme.js, favicon.svg
test/api.test.js       automated API tests (npm test)
.env.example           optional settings (PORT, JWT_SECRET)
```
