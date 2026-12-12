// Floating contact sheet, cookie note.
import { store } from './util';

export function initChrome(): void {
  // ---- floating contact button and glass sheet
  const wrap = document.querySelector<HTMLElement>('[data-fab-wrap]');
  const fab = document.querySelector<HTMLButtonElement>('[data-fab]');
  const sheet = document.querySelector<HTMLElement>('[data-contact-sheet]');
  if (wrap && fab && sheet) {
    const setOpen = (open: boolean, restore = true) => {
      sheet.hidden = !open;
      fab.setAttribute('aria-expanded', String(open));
      if (open) sheet.querySelector<HTMLElement>('a, button')?.focus();
      else if (restore) fab.focus();
    };
    fab.addEventListener('click', () => setOpen(sheet.hidden));
    sheet.querySelector('[data-contact-close]')?.addEventListener('click', () => setOpen(false));
    sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
    document.addEventListener('click', (e) => {
      if (!sheet.hidden && !wrap.contains(e.target as Node)) setOpen(false, false);
    });
    // Hidden while the mobile menu is open, and on /partners while the form is in view.
    const sync = () => {
      const hide = document.body.classList.contains('menu-open') || document.body.classList.contains('form-in-view');
      wrap.classList.toggle('is-hidden', hide);
      document.body.classList.toggle('no-fab', hide);
      if (hide) sheet.hidden = true;
    };
    new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    const form = document.querySelector('[data-partner-form]');
    if (form) {
      new IntersectionObserver(([e]) => document.body.classList.toggle('form-in-view', e.isIntersecting), { threshold: 0 }).observe(form);
    }
    sync();
  }

  // ---- cookie note
  const note = document.querySelector<HTMLElement>('[data-cookie-note]');
  if (note && store.get('sr-cookie-note') !== 'dismissed') {
    note.hidden = false;
    note.querySelector('[data-cookie-ok]')?.addEventListener('click', () => {
      store.set('sr-cookie-note', 'dismissed');
      note.hidden = true;
    });
  }
}
