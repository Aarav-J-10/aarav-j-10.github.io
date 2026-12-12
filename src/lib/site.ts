// Site-wide configuration. Everything here is either from facts.json or an environment variable.
import facts from '../data/facts.json';
import fs from 'node:fs';
import path from 'node:path';

export { facts };

export const IS_DEV = import.meta.env.DEV;
export const SITE_URL = (import.meta.env.SITE as string | undefined)?.replace(/\/$/, '') ?? '';

const env = (k: string): string | null => {
  const v = (import.meta.env as Record<string, string | undefined>)[k];
  return v && v.trim() ? v.trim() : null;
};
export const TEAM_EMAIL = env('PUBLIC_TEAM_EMAIL');
export const INSTAGRAM_URL = env('PUBLIC_INSTAGRAM_URL');
export const FORMSPREE_ENDPOINT = env('PUBLIC_FORMSPREE_ENDPOINT');
export const PLAUSIBLE_DOMAIN = env('PUBLIC_PLAUSIBLE_DOMAIN');

/** The build date, formatted in India time so a visitor's time zone never changes it. */
export const BUILD_DATE = new Date();
export const BUILD_DATE_LABEL = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Asia/Kolkata' }).format(BUILD_DATE);
export const BUILD_YEAR = new Intl.DateTimeFormat('en-GB', { year: 'numeric', timeZone: 'Asia/Kolkata' }).format(BUILD_DATE);

export const isTodo = (v: unknown): boolean => typeof v === 'string' && /^\s*TODO\b/i.test(v);
export const hasTodo = (v: unknown): boolean => typeof v === 'string' && /\bTODO\b/.test(v);

/**
 * Records a TODO that production omits. scripts/postbuild.mjs prints the de-duplicated list
 * after `astro build`, so the team knows what to supply (MASTER_PROMPT Part M).
 */
export function recordTodo(what: string, where = ''): void {
  if (IS_DEV) return;
  try {
    const file = path.join(process.cwd(), '.astro', 'omitted-todos.jsonl');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify({ what, where }) + '\n');
  } catch {
    /* recording is best-effort; never break the build */
  }
}

/** Removes a trailing "(TODO: ...)" note from a facts.json value, recording it. */
export function stripTodo(v: string, where = ''): { text: string; todo: string | null } {
  const m = v.match(/\s*\(?TODO:?\s*([^)]*)\)?\s*$/i);
  if (!m) return { text: v, todo: null };
  recordTodo(m[1] || v, where);
  return { text: v.slice(0, m.index).trim(), todo: (m[1] || '').trim() || v };
}

export const NAV = [
  { href: '/#mission', label: 'Mission' },
  { href: '/#hardware', label: 'Hardware' },
  { href: '/#results', label: 'Results' },
  { href: '/#team', label: 'Team' },
  { href: '/evidence', label: 'Evidence' },
] as const;

export const abs = (p: string): string => (p.startsWith('http') ? p : `${SITE_URL}${p.startsWith('/') ? '' : '/'}${p}`);
