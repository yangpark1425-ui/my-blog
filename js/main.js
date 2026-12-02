// 페이지 시작점: body의 data-page 값에 따라 목록 또는 본문을 그립니다.
import { initTheme } from './theme.js';
import { loadAllPosts, loadPost, SLUG_RE } from './posts.js';
import { toHTML } from './markdown.js';

const SITE = '나의 블로그';

function esc(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(value) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });
}

const tagHref = (tag) => `./?tag=${encodeURIComponent(tag)}`;

function metaHTML(post) {
  const date = post.date ? `<time datetime="${esc(post.date)}">${esc(formatDate(post.date))}</time>` : '';
  const tags = post.tags.length
    ? `<ul class="tags">${post.tags.map((t) => `<li><a class="tag" href="${tagHref(t)}">${esc(t)}</a></li>`).join('')}</ul>`
    : '';
  return `<div class="meta">${date}${tags}</div>`;
}

// ===== 목록 =====
async function renderList() {
  const list = document.getElementById('post-list');
  const filter = document.getElementById('filter');
  const tag = new URLSearchParams(location.search).get('tag');

  try {
    const all = await loadAllPosts();
    const posts = tag ? all.filter((p) => p.tags.includes(tag)) : all;

    if (tag) {
      filter.hidden = false;
      filter.innerHTML = `<span><strong>#${esc(tag)}</strong> 글 ${posts.length}편</span><a href="./">전체 보기</a>`;
      document.title = `#${tag} · ${SITE}`;
    }

    if (!posts.length) {
      list.innerHTML = `<li class="status">${tag ? '이 태그의 글이 없습니다.' : '아직 작성된 글이 없습니다.'}</li>`;
      return;
    }

    list.innerHTML = posts
      .map(
        (p) => `
        <li class="post-item">
          <h2><a href="post.html?slug=${encodeURIComponent(p.slug)}">${esc(p.title)}</a></h2>
          ${metaHTML(p)}
          ${p.description ? `<p>${esc(p.description)}</p>` : ''}
        </li>`,
      )
      .join('');
  } catch (error) {
    console.error(error);
    list.innerHTML = '<li class="status">글 목록을 불러오지 못했습니다. 로컬 서버로 열었는지 확인해 주세요.</li>';
  }
}

// ===== 본문 =====
async function renderPost() {
  const article = document.getElementById('post');
  const slug = new URLSearchParams(location.search).get('slug') ?? '';

  const fail = (message) => {
    article.innerHTML = `<p class="status">${message}</p>`;
    document.title = `글을 찾을 수 없음 · ${SITE}`;
  };

  if (!SLUG_RE.test(slug)) return fail('잘못된 주소입니다. 목록에서 글을 다시 골라 주세요.');

  try {
    const post = await loadPost(slug);
    document.title = `${post.title} · ${SITE}`;
    article.innerHTML = `
      <header class="post-header">
        <h1>${esc(post.title)}</h1>
        ${metaHTML(post)}
      </header>
      <div class="prose">${toHTML(post.body)}</div>`;
  } catch (error) {
    console.error(error);
    fail('글을 찾을 수 없습니다.');
  }
}

// ===== 시작 =====
initTheme();
document.querySelectorAll('[data-year]').forEach((el) => (el.textContent = new Date().getFullYear()));

if (document.body.dataset.page === 'post') renderPost();
else renderList();
