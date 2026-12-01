const router = require('express').Router();
const { sequelize, User, Post, Comment } = require('../models');

// GET /api/stats - row counts + the 5 most active posters
router.get('/', async (req, res) => {
  const postCount = sequelize.fn('COUNT', sequelize.col('Posts.id'));
  const [users, posts, comments, topPosters] = await Promise.all([
    User.count(),
    Post.count(),
    Comment.count(),
    // SELECT username, COUNT(Posts.id) AS postCount FROM Users LEFT JOIN Posts
    // GROUP BY Users.id ORDER BY postCount DESC LIMIT 5
    User.findAll({
      attributes: ['username', [postCount, 'postCount']],
      include: [{ model: Post, attributes: [] }],
      group: ['User.id'],
      order: [[postCount, 'DESC'], ['username', 'ASC']],
      limit: 5,
      subQuery: false,
      raw: true,
    }),
  ]);
  res.json({ users, posts, comments, topPosters: topPosters.filter((u) => u.postCount > 0) });
});

module.exports = router;
