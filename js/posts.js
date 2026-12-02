// 글 목록과 글 파일을 불러옵니다.
import { parseFrontmatter } from './frontmatter.js';

const DIR = 'posts';
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function fetchText(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url} 응답 오류 (${res.status})`);
  return res.text();
}

const toArray = (value) => (Array.isArray(value) ? value : value ? [value] : []);

/** 글 하나 불러오기 */
export async function loadPost(slug) {
  if (!SLUG_RE.test(slug)) throw new Error(`잘못된 글 주소: ${slug}`);
  const { data, body } = parseFrontmatter(await fetchText(`${DIR}/${slug}.md`));
  return {
    slug,
    title: data.title || slug,
    date: typeof data.date === 'string' ? data.date : '',
    description: data.description || '',
    tags: toArray(data.tags),
    body,
  };
}

/** 전체 글 불러오기: 날짜 최신순, 같은 날짜면 posts.json에서 뒤에 있는 글이 위로 */
export async function loadAllPosts() {
  const list = JSON.parse(await fetchText(`${DIR}/posts.json`));
  const slugs = (Array.isArray(list) ? list : []).filter((s) => typeof s === 'string' && SLUG_RE.test(s));

  const results = await Promise.allSettled(slugs.map(loadPost));
  results
    .filter((r) => r.status === 'rejected')
    .forEach((r) => console.warn('글을 불러오지 못했습니다:', r.reason));

  return results
    .filter((r) => r.status === 'fulfilled')
    .map((r) => r.value)
    .sort((a, b) => b.date.localeCompare(a.date) || slugs.indexOf(b.slug) - slugs.indexOf(a.slug));
}
