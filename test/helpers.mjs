import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const TYPES = ['worksheet', 'lab', 'quiz', 'cer'];
export const fixture = (t) => JSON.parse(readFileSync(join(ROOT, 'fixtures', `${t}.json`), 'utf8'));
export const tmp = () => mkdtempSync(join(tmpdir(), 'mcps-test-'));
export const htmlText = (html) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ');
