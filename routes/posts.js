const router = require('express').Router();
const { User, Post, Comment } = require('../models');
const { requireAuth } = require('../middleware/auth');

// Include a post's/comment's author, but never send password hashes.
// (A function, because Sequelize mutates include objects - each use needs its own.)
const author = () => ({ model: User, attributes: ['id', 'username'] });
const text = (req) => String(req.body?.body ?? '').trim();

// Loads post :id into req.post, but only if the logged-in user wrote it
async function ownPostOnly(req, res, next) {
  req.post = await Post.findByPk(req.params.id);
  if (!req.post) return res.status(404).json({ error: 'Post not found' });
  if (req.post.UserId !== req.user.id) {
    return res.status(403).json({ error: 'You can only change your own posts' });
  }
  next();
}

// GET /api/posts - public feed, newest first, with authors and comments
router.get('/', async (req, res) => {
  const posts = await Post.findAll({
    include: [author(), { model: Comment, include: [author()] }],
    order: [['createdAt', 'DESC'], [Comment, 'createdAt', 'ASC']],
  });
  res.json(posts);
});

// POST /api/posts - create a post
router.post('/', requireAuth, async (req, res) => {
  const post = await Post.create({ body: text(req), UserId: req.user.id });
  res.status(201).json(post);
});

// PUT /api/posts/:id - edit your own post
router.put('/:id', requireAuth, ownPostOnly, async (req, res) => {
  await req.post.update({ body: text(req) });
  res.json(req.post);
});

// DELETE /api/posts/:id - delete your own post (its comments are deleted too)
router.delete('/:id', requireAuth, ownPostOnly, async (req, res) => {
  await req.post.destroy();
  res.status(204).end();
});

// POST /api/posts/:id/comments - comment on any post
router.post('/:id/comments', requireAuth, async (req, res) => {
  const post = await Post.findByPk(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  const comment = await Comment.create({ body: text(req), PostId: post.id, UserId: req.user.id });
  res.status(201).json(comment);
});

module.exports = router;
