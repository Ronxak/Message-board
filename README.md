# Message Board

A minimal full stack web app. Users can sign up, log in, write posts, edit or delete their own posts, and comment on any post.

**Stack:** Node.js, Express 5, Sequelize ORM, SQLite, JWT authentication (bcrypt + httpOnly cookie), plain HTML/CSS/JavaScript frontend.

## Getting started

Requires Node.js 20.17 or newer.

```bash
npm install
npm start
```

Then open http://localhost:3000. The SQLite database file (`database.sqlite`) and its tables are created automatically on first run.

Optional environment variables:

- `PORT`: port to listen on (default `3000`)
- `JWT_SECRET`: secret used to sign login tokens. If not set, a random secret is generated at startup, so users are logged out whenever the server restarts.

## Database (3 tables)

Defined with Sequelize in [`models.js`](models.js).

| Table | Columns | Relationships |
| --- | --- | --- |
| `Users` | id, username (unique), passwordHash | has many Posts, has many Comments |
| `Posts` | id, body, UserId | belongs to a User, has many Comments |
| `Comments` | id, body, UserId, PostId | belongs to a User and a Post |

Every table also has `createdAt` and `updatedAt`. Deleting a post also deletes its comments (`ON DELETE CASCADE`).

## API routes

| Method | Route | Login required | Description |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | No | Create an account and log in |
| POST | `/api/auth/login` | No | Log in |
| POST | `/api/auth/logout` | No | Log out |
| GET | `/api/auth/me` | Yes | Get the logged-in user |
| GET | `/api/posts` | No | List all posts with their authors and comments |
| POST | `/api/posts` | Yes | Create a post |
| PUT | `/api/posts/:id` | Yes (author only) | Edit a post |
| DELETE | `/api/posts/:id` | Yes (author only) | Delete a post |
| POST | `/api/posts/:id/comments` | Yes | Comment on a post |

Request bodies are JSON, for example `{ "username": "alice", "password": "secret123" }` or `{ "body": "Hello!" }`.

## How authentication works

1. On sign up, the password is hashed with bcrypt. Only the hash is stored.
2. On login, the server checks the password against the hash and signs a JWT (valid for 7 days).
3. The JWT is sent back in an `httpOnly` cookie, so browser JavaScript can't read it.
4. The `requireAuth` middleware ([`middleware/auth.js`](middleware/auth.js)) verifies the token on protected routes and sets `req.user`.
5. The edit and delete routes also check that `req.user` wrote the post, and respond with `403` otherwise.

## Project structure

```
server.js            Express app setup, route mounting, error handler
models.js            Sequelize models (User, Post, Comment) and relationships
middleware/auth.js   JWT signing and the requireAuth middleware
routes/auth.js       register, login, logout, me
routes/posts.js      posts (create, read, update, delete) and comments
public/index.html    frontend page
public/app.js        frontend logic (fetch calls to the API)
```
