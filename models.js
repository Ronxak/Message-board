const path = require('path');
const { Sequelize, DataTypes } = require('sequelize');

// SQLite database stored in a local file (created automatically)
const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: path.join(__dirname, 'database.sqlite'),
  logging: false,
});

// Required text column with a length limit
const text = (max, label) => ({
  type: DataTypes.TEXT,
  allowNull: false,
  validate: { len: { args: [1, max], msg: `${label} must be 1-${max} characters` } },
});

const User = sequelize.define('User', {
  username: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: { msg: 'Username already taken' },
    validate: {
      len: { args: [3, 30], msg: 'Username must be 3-30 characters' },
      is: { args: /^\w+$/, msg: 'Username can only use letters, numbers and _' },
    },
  },
  passwordHash: { type: DataTypes.STRING, allowNull: false },
});

const Post = sequelize.define('Post', { body: text(500, 'Post') });

const Comment = sequelize.define('Comment', { body: text(300, 'Comment') });

// Relationships: users write posts and comments; posts have comments.
// Deleting a post also deletes its comments (ON DELETE CASCADE).
const required = () => ({ foreignKey: { allowNull: false }, onDelete: 'CASCADE' });
User.hasMany(Post, required());
Post.belongsTo(User, required());
User.hasMany(Comment, required());
Comment.belongsTo(User, required());
Post.hasMany(Comment, required());
Comment.belongsTo(Post, required());

module.exports = { sequelize, User, Post, Comment };
