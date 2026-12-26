import type { APIRoute } from 'astro';
import fs from 'node:fs/promises';
import path from 'node:path';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import remarkCallouts from '../plugins/remark-callouts.mjs';
import remarkBreaks from '../plugins/remark-breaks.mjs';
import rehypeBase from '../plugins/rehype-base.mjs';

const base = import.meta.env.BASE_URL;
const UPDATES_FILE = path.join(process.cwd(), 'src/content/updates/latest.md');

function parseFrontmatter(raw: string) {
  if (!raw.startsWith('---')) return { updated: '', body: raw };
  const lines = raw.split(/\r?\n/);
  let end = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '---') { end = i; break; }
  }
  if (end === -1) return { updated: '', body: raw };

  let updated = '';
  for (const line of lines.slice(1, end)) {
    const match = /^updated:\s*(.+)$/.exec(line);
    if (match) updated = match[1].trim().replace(/^["']|["']$/g, '');
  }
  return { updated, body: lines.slice(end + 1).join('\n').replace(/^\n+/, '') };
}

// Отдельный JSON без кэша: модалка «Последние обновления» подтягивает
// актуальный текст даже если браузер держит старый HTML страницы.
export const GET: APIRoute = async () => {
  let updated = '';
  let body = '';
  try {
    ({ updated, body } = parseFrontmatter(await fs.readFile(UPDATES_FILE, 'utf8')));
  } catch (error) {
    console.warn('[updates.json] Не удалось прочитать latest.md', error);
  }

  let html = '';
  if (body.trim()) {
    html = String(await unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkCallouts)
      .use(remarkBreaks)
      .use(remarkRehype)
      .use(rehypeBase, { base })
      .use(rehypeStringify)
      .process(body));
  }

  return new Response(JSON.stringify({ updated, html }), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store, max-age=0',
    },
  });
};
