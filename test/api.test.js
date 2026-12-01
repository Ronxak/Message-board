// Automated API tests - run with:  npm test
// Uses Node's built-in test runner and a fresh in-memory database.
process.env.NODE_ENV = 'test';
process.env.DB_FILE = ':memory:';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../server');
const { sequelize, User, Comment } = require('../models');

let server;
let baseUrl;

before(async () => {
  await sequelize.sync();
  await new Promise((resolve) => {
    server = app.listen(0, resolve); // port 0 = any free port
  });
  baseUrl = `http://localhost:${server.address().port}`;
});

after(async () => {
  server.close();
  await sequelize.close();
});

// A tiny API client that keeps its own login cookie, like a separate browser
function client() {
  let cookie = '';
  return async (method, path, body) => {
    const res = await fetch(baseUrl + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie && { cookie }) },
      body: body && JSON.stringify(body),
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    return { status: res.status, body: res.status === 204 ? null : await res.json() };
  };
}

const alice = client();
const bob = client();
const guest = client();

test('sign up validates input', async () => {
  assert.equal((await guest('POST', '/api/auth/register', { username: 'a!', password: 'secret123' })).status, 400);
  const res = await guest('POST', '/api/auth/register', { username: 'alice', password: '123' });
  assert.equal(res.status, 400);
  assert.match(res.body.error, /6-72/);
  // bcrypt ignores everything after 72 characters, so longer passwords are rejected
  assert.equal((await guest('POST', '/api/auth/register', { username: 'alice', password: 'x'.repeat(73) })).status, 400);
});

test('sign up and log in', async () => {
  const res = await alice('POST', '/api/auth/register', { username: 'alice', password: 'secret123' });
  assert.equal(res.status, 201);
  assert.equal(res.body.username, 'alice');
  assert.equal(res.body.passwordHash, undefined, 'the hash must never be sent');

  assert.equal((await bob('POST', '/api/auth/register', { username: 'alice', password: 'secret123' })).status, 409);
  assert.equal((await bob('POST', '/api/auth/register', { username: 'ALICE', password: 'secret123' })).status, 409);
  assert.equal((await bob('POST', '/api/auth/register', { username: 'bob', password: 'hunter22' })).status, 201);
  assert.equal((await bob('POST', '/api/auth/login', { username: 'bob', password: 'wrong-pass' })).status, 401);
  assert.equal((await bob('POST', '/api/auth/login', { username: 'bob', password: 'hunter22' })).status, 200);
  assert.equal((await bob('GET', '/api/auth/me')).body.username, 'bob');
});

test('passwords are stored as bcrypt hashes', async () => {
  const user = await User.findOne({ where: { username: 'alice' } });
  assert.match(user.passwordHash, /^\$2[aby]\$/);
  assert.ok(await user.checkPassword('secret123'));
  assert.ok(!(await user.checkPassword('wrong')));
});

test('protected routes require login', async () => {
  assert.equal((await guest('GET', '/api/auth/me')).body, null);
  assert.equal((await guest('POST', '/api/posts', { body: 'Hi' })).status, 401);
  assert.equal((await guest('POST', '/api/posts/1/comments', { body: 'Hi' })).status, 401);
  assert.equal((await guest('DELETE', '/api/posts/1')).status, 401);
});

test('logging out clears the session', async () => {
  const carol = client();
  await carol('POST', '/api/auth/register', { username: 'carol', password: 'secret123' });
  assert.equal((await carol('GET', '/api/auth/me')).body.username, 'carol');
  await carol('POST', '/api/auth/logout');
  assert.equal((await carol('GET', '/api/auth/me')).body, null);
  await User.destroy({ where: { username: 'carol' } }); // keep the user count for the stats test
});

test('posts: create, validate, edit, ownership, search, filter', async () => {
  const { status, body: post } = await alice('POST', '/api/posts', { body: 'Hello world' });
  assert.equal(status, 201);
  assert.equal((await alice('POST', '/api/posts', { body: '   ' })).status, 400);

  assert.equal((await bob('PUT', `/api/posts/${post.id}`, { body: 'Hacked' })).status, 403);
  assert.equal((await bob('DELETE', `/api/posts/${post.id}`)).status, 403);
  assert.equal((await alice('PUT', `/api/posts/${post.id}`, { body: 'Hello again' })).body.body, 'Hello again');

  assert.equal((await guest('GET', '/api/posts?search=again')).body.length, 1);
  assert.equal((await guest('GET', '/api/posts?search=nothing')).body.length, 0);
  assert.equal((await guest('GET', '/api/posts?user=alice')).body.length, 1);
  assert.equal((await guest('GET', '/api/posts?user=bob')).body.length, 0);
});

test('comments: add, moderate, delete with their post', async () => {
  const { body: post } = await alice('POST', '/api/posts', { body: 'Comment on this' });
  const { status, body: first } = await bob('POST', `/api/posts/${post.id}/comments`, { body: 'First!' });
  assert.equal(status, 201);
  const { body: second } = await bob('POST', `/api/posts/${post.id}/comments`, { body: 'Second' });
  const { body: own } = await alice('POST', `/api/posts/${post.id}/comments`, { body: 'Thanks!' });

  // the post's author can moderate comments on their post...
  assert.equal((await alice('DELETE', `/api/posts/${post.id}/comments/${first.id}`)).status, 204);
  // ...but other users can't delete comments that aren't theirs
  assert.equal((await bob('DELETE', `/api/posts/${post.id}/comments/${own.id}`)).status, 403);

  // deleting the post deletes its remaining comments too (ON DELETE CASCADE)
  assert.equal((await alice('DELETE', `/api/posts/${post.id}`)).status, 204);
  assert.equal(await Comment.count({ where: { id: [second.id, own.id] } }), 0);
});

test('stats count rows and rank top posters', async () => {
  const { body } = await guest('GET', '/api/stats');
  assert.deepEqual(
    { users: body.users, posts: body.posts, comments: body.comments },
    { users: 2, posts: 1, comments: 0 },
  );
  assert.deepEqual(body.topPosters, [{ username: 'alice', postCount: 1 }]);
});

test('health check and unknown routes', async () => {
  assert.equal((await guest('GET', '/api/health')).body.status, 'ok');
  assert.equal((await guest('GET', '/api/does-not-exist')).status, 404);
});
