// Command-palette search over the Pagefind index (loaded lazily on first open).
import { store, lockScroll } from './util';

interface PFResult { url: string; excerpt: string; meta: { title?: string } }
interface Pagefind {
  options(o: Record<string, unknown>): Promise<void>;
  search(q: string): Promise<{ results: { data(): Promise<PFResult> }[] } | null>;
  debouncedSearch?(q: string, o?: unknown, ms?: number): Promise<{ results: { data(): Promise<PFResult> }[] } | null>;
}

export function initSearch(): void {
  const dlg = document.querySelector<HTMLDialogElement>('[data-search]');
  if (!dlg || typeof dlg.showModal !== 'function') return;
  const input = dlg.querySelector<HTMLInputElement>('[data-search-input]')!;
  const list = dlg.querySelector<HTMLUListElement>('[data-search-results]')!;
  const empty = dlg.querySelector<HTMLElement>('[data-search-empty]')!;
  const skeleton = dlg.querySelector<HTMLElement>('[data-search-skeleton]')!;
  const recentBox = dlg.querySelector<HTMLElement>('[data-search-recent]')!;
  const recentList = dlg.querySelector<HTMLUListElement>('[data-search-recent-list]')!;
  const status = dlg.querySelector<HTMLElement>('[data-search-status]')!;
  let pf: Promise<Pagefind | null> | null = null;
  let opener: HTMLElement | null = null;
  let active = -1;
  let seq = 0;

  const load = (): Promise<Pagefind | null> => {
    if (!pf) {
      skeleton.hidden = false;
      const url = '/pagefind/pagefind.js';
      pf = import(/* @vite-ignore */ url)
        .then(async (m: Pagefind) => { await m.options({ excerptLength: 22 }); return m; })
        .catch(() => null)
        .finally(() => { skeleton.hidden = true; });
    }
    return pf;
  };

  const recent = (): string[] => { try { return JSON.parse(store.get('sr-recent', 'session') || '[]'); } catch { return []; } };
  const remember = (q: string) => {
    const r = [q, ...recent().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 5);
    store.set('sr-recent', JSON.stringify(r), 'session');
  };
  const showRecent = () => {
    const r = recent();
    recentBox.hidden = r.length === 0 || input.value.trim() !== '';
    recentList.replaceChildren(...r.map((q) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = q;
      b.addEventListener('click', () => { input.value = q; run(); input.focus(); });
      li.append(b); return li;
    }));
  };

  const setActive = (i: number) => {
    const opts = [...list.querySelectorAll<HTMLElement>('[role="option"]')];
    active = opts.length ? (i + opts.length) % opts.length : -1;
    opts.forEach((o, k) => o.setAttribute('aria-selected', String(k === active)));
    if (active >= 0) { input.setAttribute('aria-activedescendant', opts[active].id); opts[active].scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  };

  async function run() {
    const q = input.value.trim();
    const my = ++seq;
    showRecent();
    if (!q) { list.replaceChildren(); empty.hidden = true; input.setAttribute('aria-expanded', 'false'); setActive(-1); return; }
    const m = await load();
    if (my !== seq) return;
    if (!m) { empty.hidden = false; empty.textContent = 'Search is available on the published site.'; return; }
    const res = await m.search(q);
    if (my !== seq || !res) return;
    const data = await Promise.all(res.results.slice(0, 8).map((r) => r.data()));
    if (my !== seq) return;
    list.replaceChildren(...data.map((d, i) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'option'); li.id = `sr-opt-${i}`; li.setAttribute('aria-selected', 'false');
      const a = document.createElement('a');
      a.href = d.url.replace(/\.html$/, '');
      a.tabIndex = -1;
      const t = document.createElement('span'); t.className = 'r-title'; t.textContent = d.meta.title || d.url;
      const ex = document.createElement('span'); ex.className = 'r-excerpt'; ex.innerHTML = d.excerpt; // Pagefind escapes text and adds <mark>
      a.append(t, ex);
      a.addEventListener('click', () => remember(q));
      li.append(a); return li;
    }));
    const none = data.length === 0;
    empty.hidden = !none;
    if (none) empty.textContent = `No results for '${q}'. Try 'latch', 'CREST' or 'drop error'.`;
    input.setAttribute('aria-expanded', String(!none));
    status.textContent = none ? empty.textContent : `${data.length} result${data.length === 1 ? '' : 's'}`;
    setActive(none ? -1 : 0);
  }

  const open = () => {
    if (dlg.open) return;
    opener = document.activeElement as HTMLElement;
    dlg.showModal();
    document.body.classList.add('search-open');
    lockScroll(true);
    input.focus();
    input.select();
    showRecent();
    void load();
  };
  const close = () => { if (dlg.open) dlg.close(); };
  dlg.addEventListener('close', () => {
    document.body.classList.remove('search-open');
    lockScroll(false);
    opener?.focus();
  });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  dlg.querySelector('[data-search-close]')?.addEventListener('click', close);

  let timer = 0;
  input.addEventListener('input', () => { window.clearTimeout(timer); timer = window.setTimeout(run, 140); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Enter') {
      const a = list.querySelector<HTMLAnchorElement>(`#sr-opt-${active} a`);
      if (a) { e.preventDefault(); remember(input.value.trim()); location.href = a.href; }
    }
  });

  document.addEventListener('click', (e) => {
    if ((e.target as Element).closest('[data-search-open]')) { e.preventDefault(); open(); }
  });
  document.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    const typing = t.closest('input, textarea, select, [contenteditable="true"]');
    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); dlg.open ? close() : open(); }
    else if (e.key === '/' && !typing && !dlg.open) { e.preventDefault(); open(); }
  });
}
