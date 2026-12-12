// Evidence locker: type chips (toggle buttons) and a title filter; images open in a lightbox with
// the alt text as the caption; CSVs open as a table preview with Copy and Download.
import { copyText } from '../scripts/copy';
import { isApple } from '../scripts/util';

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v !== '')) rows.push(row);
  return rows;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};

export function init(root: HTMLElement): void {
  const rows = [...root.querySelectorAll<HTMLTableRowElement>('[data-ev-row]')];
  const chips = [...root.querySelectorAll<HTMLButtonElement>('[data-ev-type]')];
  const search = root.querySelector<HTMLInputElement>('[data-ev-search]');
  const count = root.querySelector<HTMLElement>('[data-ev-count]');
  const empty = root.querySelector<HTMLElement>('[data-ev-empty]');

  function apply() {
    const on = chips.filter((c) => c.getAttribute('aria-pressed') === 'true').map((c) => c.dataset.evType);
    const term = (search?.value ?? '').trim().toLowerCase();
    let shown = 0;
    for (const r of rows) {
      const ok = (!on.length || on.includes(r.dataset.type)) && (!term || (r.dataset.title ?? '').includes(term));
      r.hidden = !ok;
      if (ok) shown++;
    }
    if (empty) empty.hidden = shown > 0;
    if (count) count.textContent = on.length || term ? `Showing ${shown} of ${rows.length} items.` : '';
  }
  chips.forEach((c) => c.addEventListener('click', () => {
    c.setAttribute('aria-pressed', String(c.getAttribute('aria-pressed') !== 'true'));
    apply();
  }));
  search?.addEventListener('input', apply);

  // If someone arrives on #id for a filtered-out row, show it.
  const reveal = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    const r = id ? rows.find((x) => x.id === id) : null;
    if (r && r.hidden) { chips.forEach((c) => c.setAttribute('aria-pressed', 'false')); if (search) search.value = ''; apply(); r.scrollIntoView(); }
  };
  window.addEventListener('hashchange', reveal);

  // ---- modal
  const dialog = document.querySelector<HTMLDialogElement>('[data-ev-modal]');
  if (!dialog) return;
  const title = dialog.querySelector<HTMLElement>('[data-ev-modal-title]')!;
  const body = dialog.querySelector<HTMLElement>('[data-ev-modal-body]')!;
  let trigger: HTMLElement | null = null;
  dialog.querySelector('[data-ev-close]')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { body.replaceChildren(); trigger?.focus(); });

  root.addEventListener('click', async (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[data-ev-kind]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    trigger = a;
    title.textContent = a.dataset.title ?? '';
    if (a.dataset.evKind === 'image') {
      const img = el('img', { src: a.href, alt: a.dataset.alt ?? '', decoding: 'async' });
      body.replaceChildren(el('figure', {}, img, el('figcaption', { textContent: a.dataset.alt ?? '' })));
      dialog.showModal();
      return;
    }
    // CSV preview
    body.replaceChildren(el('p', { textContent: 'Loading the table…' }));
    dialog.showModal();
    try {
      const res = await fetch(a.href);
      if (!res.ok) throw new Error(String(res.status));
      const text = await res.text();
      const data = parseCsv(text);
      const [head, ...rest] = data;
      const table = el('table', { className: 'data-table' },
        el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { scope: 'col', textContent: h })))),
        el('tbody', {}, ...rest.map((r) => el('tr', {}, ...r.map((v) => el('td', { textContent: v, className: /^[\d.\-–\s]+$/.test(v) ? '' : 'text' }))))));
      const status = el('span', { className: 'copy-status' });
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      const copy = el('button', { type: 'button', className: 'ctl', textContent: 'Copy CSV' });
      copy.addEventListener('click', async () => {
        const ok = await copyText(text);
        status.textContent = ok ? 'Copied' : `Press ${isApple() ? '⌘ C' : 'Ctrl C'} to copy`;
        if (!ok) { const range = document.createRange(); range.selectNodeContents(table); getSelection()?.removeAllRanges(); getSelection()?.addRange(range); }
        window.setTimeout(() => (status.textContent = ''), 2000);
      });
      const dl = el('a', { href: a.href, className: 'btn btn--secondary btn--small', textContent: 'Download CSV' });
      dl.setAttribute('download', '');
      body.replaceChildren(
        el('div', { className: 'ev-modal-tools' }, copy, dl, status),
        el('p', { className: 'secondary', textContent: `${rest.length} rows.` }),
        el('div', { className: 'table-scroll' }, table),
      );
    } catch {
      const dl = el('a', { href: a.href, textContent: 'download the CSV' });
      dl.setAttribute('download', '');
      body.replaceChildren(el('p', {}, 'The preview didn’t load. You can ', dl, ' instead.'));
    }
  });
}
