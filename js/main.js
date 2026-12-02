import { initTheme } from './theme.js';
import { parseFrontmatter } from './frontmatter.js';
import { toHTML } from './markdown.js';

const SITE_NAME = '나의 블로그';
const POSTS_DIR = 'posts';
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// ===== 유틸 =====
function escapeHTML(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(value) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });
}

function toArray(value) {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

async function fetchText(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} 응답 오류 (${response.status})`);
  return response.text();
}

async function loadPost(slug) {
  const text = await fetchText(`${POSTS_DIR}/${slug}.md`);
  const { data, body } = parseFrontmatter(text);
  return {
    slug,
    title: data.title || slug,
    date: data.date || '',
    description: data.description || '',
    tags: toArray(data.tags),
    body,
  };
}

function metaHTML(post) {
  const date = post.date
    ? `<time datetime="${escapeHTML(post.date)}">${escapeHTML(formatDate(post.date))}</time>`
    : '';
  const tags = post.tags.length
    ? `<ul class="tag-list">${post.tags.map((tag) => `<li class="tag">${escapeHTML(tag)}</li>`).join('')}</ul>`
    : '';
  return `<div class="post-meta">${date}${tags}</div>`;
}

// ===== 글 목록 =====
async function renderList() {
  const list = document.getElementById('post-list');

  try {
    const slugs = JSON.parse(await fetchText(`${POSTS_DIR}/posts.json`)).filter((slug) => SLUG_RE.test(slug));

    // 일부 글을 못 읽어도 나머지는 보여줌
    const results = await Promise.allSettled(slugs.map(loadPost));
    const posts = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    results
      .filter((r) => r.status === 'rejected')
      .forEach((r) => console.warn('글을 불러오지 못했습니다:', r.reason));

    // 날짜 최신순. 날짜가 같으면 posts.json에서 나중에 추가한 글이 위로
    posts.sort(
      (a, b) => String(b.date).localeCompare(String(a.date)) || slugs.indexOf(b.slug) - slugs.indexOf(a.slug),
    );

    if (!posts.length) {
      list.innerHTML = '<li class="status">아직 작성된 글이 없습니다.</li>';
      return;
    }

    list.innerHTML = posts
      .map(
        (post) => `
        <li class="post-item">
          <h2><a href="post.html?slug=${encodeURIComponent(post.slug)}">${escapeHTML(post.title)}</a></h2>
          ${metaHTML(post)}
          ${post.description ? `<p>${escapeHTML(post.description)}</p>` : ''}
        </li>`,
      )
      .join('');
  } catch (error) {
    console.error(error);
    list.innerHTML = '<li class="status">글 목록을 불러오지 못했습니다. 로컬 서버로 열었는지 확인해 주세요.</li>';
  }
}

// ===== 글 상세 =====
async function renderPost() {
  const article = document.getElementById('post');
  const slug = new URLSearchParams(location.search).get('slug') ?? '';

  if (!SLUG_RE.test(slug)) {
    article.innerHTML = '<p class="status">잘못된 주소입니다. 글 목록에서 다시 선택해 주세요.</p>';
    document.title = `글을 찾을 수 없음 · ${SITE_NAME}`;
    return;
  }

  try {
    const post = await loadPost(slug);
    document.title = `${post.title} · ${SITE_NAME}`;
    article.innerHTML = `
      <header class="post-header">
        <h1>${escapeHTML(post.title)}</h1>
        ${metaHTML(post)}
      </header>
      <div class="post-content">${toHTML(post.body)}</div>`;
  } catch (error) {
    console.error(error);
    article.innerHTML = '<p class="status">글을 찾을 수 없습니다.</p>';
    document.title = `글을 찾을 수 없음 · ${SITE_NAME}`;
  }
}

// ===== 시작 =====
initTheme();

const year = document.getElementById('year');
if (year) year.textContent = new Date().getFullYear();

if (document.body.dataset.page === 'post') {
  renderPost();
} else {
  renderList();
}
