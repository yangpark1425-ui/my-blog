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

function tagsHTML(tags) {
  if (!tags.length) return '';
  return `<ul class="tag-list">${tags.map((tag) => `<li class="tag">${escapeHTML(tag)}</li>`).join('')}</ul>`;
}

// 타임라인용 날짜: 큰 '일' + 작은 '연.월'
function timelineDateHTML(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (!match) return '<span class="post-date"></span>';
  const [, year, month, day] = match;
  return `
    <time class="post-date" datetime="${escapeHTML(value)}">
      <span class="post-date-day">${day}</span>
      <span class="post-date-month">${year}.${month}</span>
    </time>`;
}

// 한국어 기준 분당 약 500자로 읽는 시간을 어림잡음
function readingMinutes(body) {
  return Math.max(1, Math.round(body.replace(/\s+/g, '').length / 500));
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

    const count = document.getElementById('post-count');
    if (count) count.textContent = `(${posts.length})`;

    list.innerHTML = posts
      .map(
        (post) => `
        <li class="post-item">
          ${timelineDateHTML(post.date)}
          <div class="post-summary">
            <h3><a href="post.html?slug=${encodeURIComponent(post.slug)}">${escapeHTML(post.title)}</a></h3>
            ${post.description ? `<p>${escapeHTML(post.description)}</p>` : ''}
            ${tagsHTML(post.tags)}
          </div>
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
    const date = post.date
      ? `<time datetime="${escapeHTML(post.date)}">${escapeHTML(formatDate(post.date))}</time>`
      : '';
    article.innerHTML = `
      <header class="post-header">
        ${tagsHTML(post.tags)}
        <h1>${escapeHTML(post.title)}</h1>
        <p class="post-meta">${date}<span>${readingMinutes(post.body)}분 읽기</span></p>
      </header>
      <div class="post-content">${toHTML(post.body)}</div>`;
    initReadProgress();
  } catch (error) {
    console.error(error);
    article.innerHTML = '<p class="status">글을 찾을 수 없습니다.</p>';
    document.title = `글을 찾을 수 없음 · ${SITE_NAME}`;
  }
}

// ===== 읽기 진행 막대 =====
function initReadProgress() {
  const bar = document.getElementById('read-progress');
  if (!bar) return;

  let scheduled = false;
  const update = () => {
    scheduled = false;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? Math.min(1, window.scrollY / max) : 1;
    bar.style.transform = `scaleX(${ratio})`;
  };
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(update);
  };

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  update();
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
