const path = require('path');
const bcrypt = require('bcryptjs');
const { Sequelize, DataTypes } = require('sequelize');

// SQLite database stored in a local file (tests use DB_FILE=:memory:)
const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: process.env.DB_FILE || path.join(__dirname, 'database.sqlite'),
  logging: false,
});

// Required text column with a length limit
const text = (max, label) => ({
  type: DataTypes.TEXT,
  allowNull: false,
  validate: { len: { args: [1, max], msg: `${label} must be 1-${max} characters` } },
});

// ---------- Users ----------
const User = sequelize.define(
  'User',
  {
    username: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: { msg: 'Username already taken' },
      validate: {
        len: { args: [3, 30], msg: 'Username must be 3-30 characters' },
        is: { args: /^\w+$/, msg: 'Username can only use letters, numbers and _' },
      },
    },
    // VIRTUAL = not a database column. The plain password only lives in memory.
    // Max 72 characters because bcrypt ignores anything after that.
    password: {
      type: DataTypes.VIRTUAL,
      validate: { len: { args: [6, 72], msg: 'Password must be 6-72 characters' } },
    },
    passwordHash: {
      type: DataTypes.STRING,
      allowNull: false,
      validate: { notNull: { msg: 'Password is required' } },
    },
  },
  {
    hooks: {
      // Model hook: hash the password before the user is validated and saved
      async beforeValidate(user) {
        if (user.password) user.passwordHash = await bcrypt.hash(user.password, 10);
      },
    },
  },
);

// Instance method: does a login attempt match the stored hash?
User.prototype.checkPassword = function (password) {
  return bcrypt.compare(password, this.passwordHash);
};

// Never send the password (or its hash) to the browser
User.prototype.toJSON = function () {
  const { password, passwordHash, ...safe } = this.get();
  return safe;
};

// ---------- Posts & Comments ----------
const Post = sequelize.define('Post', { body: text(500, 'Post') });

const Comment = sequelize.define('Comment', { body: text(300, 'Comment') });

// ---------- Relationships ----------
// User 1-* Post, User 1-* Comment, Post 1-* Comment.
// Deleting a post also deletes its comments (ON DELETE CASCADE).
const required = () => ({ foreignKey: { allowNull: false }, onDelete: 'CASCADE' });
User.hasMany(Post, required());
Post.belongsTo(User, required());
User.hasMany(Comment, required());
Comment.belongsTo(User, required());
Post.hasMany(Comment, required());
Comment.belongsTo(Post, required());

module.exports = { sequelize, User, Post, Comment };
