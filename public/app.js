// ---------- helpers ----------
const $ = (selector) => document.querySelector(selector);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`); // prevents XSS
const formData = (form) => Object.fromEntries(new FormData(form));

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
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

// Wrap an event handler so any error is shown on the page
const handle = (fn) => async (event) => {
  try {
    await fn(event);
    $('#error').textContent = '';
  } catch (err) {
    $('#error').textContent = err.message;
  }
};

// ---------- state + rendering ----------
let me = null; // logged-in user, or null
let posts = [];

async function render() {
  $('#auth-form').hidden = !!me;
  $('#post-form').hidden = !me;
  $('#user-bar').hidden = !me;
  $('#me').textContent = me?.username ?? '';

  posts = await api('GET', '/api/posts');
  $('#feed').innerHTML = posts.length
    ? posts.map(postHtml).join('')
    : '<p class="empty">No posts yet.</p>';
}

function postHtml(p) {
  const mine = me?.id === p.UserId;
  const comments = p.Comments
    .map((c) => `<li><b>@${esc(c.User.username)}</b> ${esc(c.body)}</li>`)
    .join('');
  return `
    <article>
      <div class="meta">
        <b>@${esc(p.User.username)}</b> · ${new Date(p.createdAt).toLocaleString()}
        ${mine ? `<button class="link" data-edit="${p.id}">edit</button>
                  <button class="link" data-delete="${p.id}">delete</button>` : ''}
      </div>
      <p>${esc(p.body)}</p>
      ${comments ? `<ul>${comments}</ul>` : ''}
      ${me ? `<form data-post="${p.id}">
                <input name="body" maxlength="300" placeholder="Write a comment..." required>
                <button>Reply</button>
              </form>` : ''}
    </article>`;
}

// ---------- events ----------
$('#auth-form').addEventListener('submit', handle(async (e) => {
  e.preventDefault();
  const action = e.submitter.value; // "login" or "register"
  me = await api('POST', `/api/auth/${action}`, formData(e.target));
  e.target.reset();
  await render();
}));

$('#logout').addEventListener('click', handle(async () => {
  await api('POST', '/api/auth/logout');
  me = null;
  await render();
}));

$('#post-form').addEventListener('submit', handle(async (e) => {
  e.preventDefault();
  await api('POST', '/api/posts', formData(e.target));
  e.target.reset();
  await render();
}));

// Comment forms inside posts
$('#feed').addEventListener('submit', handle(async (e) => {
  e.preventDefault();
  await api('POST', `/api/posts/${e.target.dataset.post}/comments`, formData(e.target));
  await render();
}));

// Edit / delete buttons inside posts
$('#feed').addEventListener('click', handle(async (e) => {
  const { edit, delete: del } = e.target.dataset;
  if (edit) {
    const post = posts.find((p) => p.id === Number(edit));
    const body = prompt('Edit your post:', post.body);
    if (body === null) return;
    await api('PUT', `/api/posts/${edit}`, { body });
  } else if (del) {
    if (!confirm('Delete this post?')) return;
    await api('DELETE', `/api/posts/${del}`);
  } else {
    return;
  }
  await render();
}));

// ---------- start: check if already logged in (cookie), then show the feed ----------
handle(async () => {
  me = await api('GET', '/api/auth/me').catch(() => null);
  await render();
})();
