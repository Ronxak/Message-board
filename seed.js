// Fills the database with demo data:  npm run seed
// WARNING: this deletes everything that is already in the database.
const { sequelize, User, Post, Comment } = require('./models');

const PASSWORD = 'password123'; // demo accounts only
const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60 * 1000);

// [author, text, minutes ago, [[commenter, text, minutes ago], ...]]
const posts = [
  ['alice', 'Just finished the Express + Sequelize assignment 🎉 Anyone else find associations confusing at first?', 180, [
    ['bob', 'Totally! hasMany vs belongsTo took me a while to get.', 170],
    ['chen', 'Drawing the tables on paper first helped me a lot.', 150],
  ]],
  ['bob', 'Pro tip: never store plain-text passwords. bcrypt adds a random salt, so two identical passwords still get different hashes 🔐', 95, [
    ['alice', 'That explains why all the hashes look different!', 90],
  ]],
  ['chen', 'How do you test API routes without clicking around in the browser?', 40, [
    ['bob', 'Node has a built-in test runner now: node --test', 35],
    ['alice', 'curl is great for quick checks too.', 30],
  ]],
  ['alice', 'Study group for the final on Thursday at 4pm in the library. Bring snacks 🍪', 8, []],
];

async function seed() {
  await sequelize.sync({ force: true }); // drop and recreate all tables

  // create() one by one (not bulkCreate) so the password-hashing hook runs
  const users = {};
  for (const username of ['alice', 'bob', 'chen']) {
    users[username] = await User.create({ username, password: PASSWORD });
  }

  // silent: true keeps our custom timestamps instead of "now"
  for (const [author, body, ago, comments] of posts) {
    const time = minutesAgo(ago);
    const post = await Post.create(
      { body, UserId: users[author].id, createdAt: time, updatedAt: time },
      { silent: true },
    );
    for (const [commenter, text, commentAgo] of comments) {
      const commentTime = minutesAgo(commentAgo);
      await Comment.create(
        { body: text, PostId: post.id, UserId: users[commenter].id, createdAt: commentTime, updatedAt: commentTime },
        { silent: true },
      );
    }
  }

  console.log(`Seeded ${await User.count()} users, ${await Post.count()} posts, ${await Comment.count()} comments.`);
  console.log(`Log in as alice, bob or chen with password "${PASSWORD}"`);
  await sequelize.close();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
