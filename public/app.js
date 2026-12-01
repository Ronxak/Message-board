/* Message Board - frontend (plain JavaScript, no framework).
   Talks to the Express API with fetch() and re-draws the page from `state`. */

// ---------- small helpers ----------
const $ = (selector) => document.querySelector(selector);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`); // prevents XSS
const formData = (form) => Object.fromEntries(new FormData(form));

// SVG icons (their color comes from CSS: stroke = currentColor)
const icon = (paths) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
const icons = {
  edit: icon('<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>'),
  trash: icon('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>'),
  close: icon('<path d="M18 6 6 18M6 6l12 12"/>'),
};

// Call the JSON API; throws an Error with the server's message on failure
async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  }).catch(() => {
    throw new Error('Cannot reach the server. Start it with "npm start" and open http://localhost:3000');
  });
  const data = await res.json().catch(() => null);
  if (res.status === 401 && state.me) {
    // our login expired (e.g. the server restarted): switch to the logged-out view
    state.me = null;
    renderAuth();
    renderFeed();
  }
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

// Pop-up message at the bottom of the screen
function toast(message, type = 'success') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  $('#toasts').append(el);
  setTimeout(() => el.remove(), 3600);
}

// Wrap an async event handler: any error is shown as a red toast
const handle = (fn) => async (event) => {
  try {
    await fn(event);
  } catch (err) {
    toast(err.message, 'error');
  }
};

// Round avatar with the user's first letter; the same name always gets the same color
function avatar(name, size = '') {
  let hue = 0;
  for (const ch of name) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  return `<span class="avatar ${size}" style="--hue:${hue}" aria-hidden="true">${esc(name[0].toUpperCase())}</span>`;
}

// "just now", "5 minutes ago", "yesterday", ...
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
function timeAgo(date) {
  let value = (new Date(date) - Date.now()) / 1000; // seconds, negative = in the past
  if (value > -45) return 'just now';
  for (const [size, unit] of [[60, 'second'], [60, 'minute'], [24, 'hour'], [7, 'day'], [4.35, 'week'], [12, 'month']]) {
    if (Math.abs(value) < size) return relative.format(Math.round(value), unit);
    value /= size;
  }
  return relative.format(Math.round(value), 'year');
}
const timeTag = (date) =>
  `<time datetime="${esc(date)}" title="${new Date(date).toLocaleString()}">${timeAgo(date)}</time>`;

// Animate a number from what is shown now to `to`
function countUp(el, to) {
  const from = Number(el.textContent) || 0;
  const start = performance.now();
  const step = (now) => {
    const t = Math.min((now - start) / 700, 1);
    el.textContent = Math.round(from + (to - from) * (1 - (1 - t) ** 3)); // ease-out
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---------- state ----------
const state = {
  me: null, // logged-in user, or null
  posts: [], // the current feed
  search: '', // text in the search box
  user: '', // show only this user's posts
  editing: null, // id of the post being edited
  authMode: 'login', // 'login' or 'register'
};
const seen = new Set(); // posts already on screen (only new ones animate in)

// ---------- rendering ----------
function renderAuth() {
  const { me, authMode } = state;
  $('#welcome').hidden = !!me;
  $('#composer').hidden = !me;
  $('#user-chip').hidden = !me;
  if (me) {
    $('#me-avatar').innerHTML = avatar(me.username, 'sm');
    $('#me-name').textContent = `@${me.username}`;
    $('#composer-avatar').innerHTML = avatar(me.username);
  }
  document.querySelectorAll('.tab').forEach((tab) => tab.classList.toggle('active', tab.dataset.mode === authMode));
  $('#auth-submit').textContent = authMode === 'login' ? 'Log in' : 'Create account';
  $('#auth-form').elements.password.autocomplete = authMode === 'login' ? 'current-password' : 'new-password';
  $('#auth-hint').hidden = authMode === 'login';
}

function renderFeed() {
  const { posts, user, search } = state;
  $('#filter').hidden = !user;
  $('#filter').innerHTML = user
    ? `Showing posts by ${avatar(user, 'xs')} <b>@${esc(user)}</b>
       <button class="link" data-action="clear-filter">Show everyone</button>`
    : '';
  $('#feed').innerHTML = posts.length
    ? posts.map(postHtml).join('')
    : `<div class="card empty"><b>${search || user ? '🔍' : '✨'}</b>
       ${search || user ? 'No posts match.' : 'No posts yet. Be the first!'}</div>`;
  posts.forEach((p) => seen.add(p.id));
}

function postHtml(p, i) {
  const { me, editing } = state;
  const mine = me?.id === p.UserId;
  const edited = new Date(p.updatedAt) - new Date(p.createdAt) > 1000;
  const comments = p.Comments.map((c) => commentHtml(c, p)).join('');
  const replyForm = me
    ? `<form class="comment-form" data-form="comment" data-id="${p.id}">
         ${avatar(me.username, 'xs')}
         <input name="body" maxlength="300" placeholder="Write a reply..." required aria-label="Write a reply">
         <button class="ghost small">Reply</button>
       </form>`
    : '';
  return `
    <article class="card post${seen.has(p.id) ? '' : ' enter'}" style="--i:${i}">
      <header class="post-head">
        ${avatar(p.User.username)}
        <div>
          <button class="name" data-action="filter-user" data-user="${esc(p.User.username)}">@${esc(p.User.username)}</button>
          <div class="meta">${timeTag(p.createdAt)}${edited ? ' · edited' : ''}</div>
        </div>
        ${mine && editing !== p.id ? `
          <div class="post-actions">
            <button class="icon-btn" data-action="edit" data-id="${p.id}" title="Edit post" aria-label="Edit post">${icons.edit}</button>
            <button class="icon-btn danger" data-action="delete-post" data-id="${p.id}" title="Delete post" aria-label="Delete post">${icons.trash}</button>
          </div>` : ''}
      </header>
      ${editing === p.id ? `
        <form class="edit-form" data-form="edit" data-id="${p.id}">
          <textarea name="body" maxlength="500" required aria-label="Edit post">${esc(p.body)}</textarea>
          <div class="row-end">
            <button type="button" class="ghost small" data-action="cancel-edit">Cancel</button>
            <button class="primary small">Save</button>
          </div>
        </form>` : `<p class="body">${esc(p.body)}</p>`}
      ${comments || replyForm ? `<div class="comments">${comments}${replyForm}</div>` : ''}
    </article>`;
}

function commentHtml(c, post) {
  // comment authors can delete their comment; post authors can moderate their thread
  const canDelete = state.me && [c.UserId, post.UserId].includes(state.me.id);
  return `
    <div class="comment">
      ${avatar(c.User.username, 'xs')}
      <div class="bubble">
        <button class="name" data-action="filter-user" data-user="${esc(c.User.username)}">@${esc(c.User.username)}</button>
        ${esc(c.body)} <span class="meta">· ${timeTag(c.createdAt)}</span>
      </div>
      ${canDelete ? `<button class="icon-btn danger" data-action="delete-comment" data-id="${c.id}" data-post="${post.id}"
        title="Delete comment" aria-label="Delete comment">${icons.close}</button>` : ''}
    </div>`;
}

// ---------- loading data ----------
let feedRequest = 0; // only the newest feed request may update the page
async function loadFeed() {
  const request = ++feedRequest;
  const params = new URLSearchParams();
  if (state.search) params.set('search', state.search);
  if (state.user) params.set('user', state.user);
  const query = params.toString();
  const posts = await api('GET', query ? `/api/posts?${query}` : '/api/posts');
  if (request !== feedRequest) return; // a newer search/filter started meanwhile
  state.posts = posts;
  renderFeed();
}

async function loadStats() {
  const stats = await api('GET', '/api/stats');
  countUp($('#stat-users'), stats.users);
  countUp($('#stat-posts'), stats.posts);
  countUp($('#stat-comments'), stats.comments);
  const medals = ['🥇', '🥈', '🥉'];
  $('#leaders').innerHTML = stats.topPosters.length
    ? stats.topPosters.map((u, i) => `
        <li><button class="leader" data-action="filter-user" data-user="${esc(u.username)}">
          <span class="rank">${medals[i] ?? i + 1}</span>${avatar(u.username, 'xs')} @${esc(u.username)}
          <span class="count">${u.postCount} post${u.postCount === 1 ? '' : 's'}</span>
        </button></li>`).join('')
    : '<li class="muted small">No posts yet</li>';
}

const refresh = () => Promise.all([loadFeed(), loadStats()]);

// ---------- clicks: every element with data-action="..." ----------
const actions = {
  mode(el) {
    state.authMode = el.dataset.mode;
    renderAuth();
  },
  async logout() {
    await api('POST', '/api/auth/logout');
    state.me = null;
    state.editing = null;
    renderAuth();
    renderFeed();
    toast('Logged out. See you soon! 👋');
  },
  theme() {
    const root = document.documentElement;
    const isDark = root.dataset.theme
      ? root.dataset.theme === 'dark'
      : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = isDark ? 'light' : 'dark';
    try {
      localStorage.setItem('theme', root.dataset.theme);
    } catch {}
  },
  'filter-user'(el) {
    state.user = el.dataset.user;
    scrollTo({ top: 0, behavior: 'smooth' });
    return loadFeed();
  },
  'clear-filter'() {
    state.user = '';
    return loadFeed();
  },
  edit(el) {
    state.editing = Number(el.dataset.id);
    renderFeed();
    const textarea = $('.edit-form textarea');
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  },
  'cancel-edit'() {
    state.editing = null;
    renderFeed();
  },
  async 'delete-post'(el) {
    if (!confirmClick(el)) return;
    await api('DELETE', `/api/posts/${el.dataset.id}`);
    toast('Post deleted');
    await refresh();
  },
  async 'delete-comment'(el) {
    if (!confirmClick(el)) return;
    await api('DELETE', `/api/posts/${el.dataset.post}/comments/${el.dataset.id}`);
    toast('Comment deleted');
    await refresh();
  },
};

// Two-click delete: the first click turns the button red for 3 seconds
function confirmClick(el) {
  if (el.classList.contains('armed')) return true;
  el.classList.add('armed');
  setTimeout(() => el.classList.remove('armed'), 3000);
  return false;
}

document.addEventListener('click', handle(async (e) => {
  const el = e.target.closest('[data-action]');
  if (el) await actions[el.dataset.action](el);
}));

// ---------- forms: every <form data-form="..."> ----------
const forms = {
  async auth(form) {
    state.me = await api('POST', `/api/auth/${state.authMode}`, formData(form));
    form.reset();
    renderAuth();
    toast(state.authMode === 'register'
      ? `Welcome aboard, @${state.me.username}! 🎉`
      : `Welcome back, @${state.me.username}!`);
    await refresh();
  },
  async post(form) {
    await api('POST', '/api/posts', formData(form));
    form.reset();
    updateCounter();
    toast('Posted! ✨');
    await refresh();
  },
  async comment(form) {
    await api('POST', `/api/posts/${form.dataset.id}/comments`, formData(form));
    await refresh();
  },
  async edit(form) {
    await api('PUT', `/api/posts/${form.dataset.id}`, formData(form));
    state.editing = null;
    toast('Post updated');
    await refresh();
  },
};

document.addEventListener('submit', handle(async (e) => {
  e.preventDefault();
  await forms[e.target.dataset.form](e.target);
}));

// Ctrl/Cmd + Enter submits the form you're typing in
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && e.target.form) e.target.form.requestSubmit();
});

// ---------- composer: live character counter ----------
const composerText = $('#composer textarea');
function updateCounter() {
  const length = composerText.value.length;
  $('#counter').textContent = `${length} / 500`;
  $('#counter').classList.toggle('warn', length > 450);
}
composerText.addEventListener('input', updateCounter);

// ---------- search box (waits until you stop typing) ----------
let searchTimer;
$('#search').addEventListener('input', (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(handle(() => {
    state.search = e.target.value.trim();
    return loadFeed();
  }), 250);
});

// ---------- start: already logged in? (cookie) then load everything ----------
handle(async () => {
  state.me = await api('GET', '/api/auth/me'); // null when not logged in
  renderAuth();
  await refresh();
})();

// Every 30 seconds: refresh the "5 minutes ago" labels and the board stats
setInterval(() => {
  document.querySelectorAll('time[datetime]').forEach((t) => (t.textContent = timeAgo(t.dateTime)));
  loadStats().catch(() => {}); // ignore if the server is briefly unreachable
}, 30000);
