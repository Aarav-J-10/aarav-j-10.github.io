// Partner enquiry form (MASTER_PROMPT Part H): validation on blur and submit, an error summary,
// a confirmation modal, one request per submission, offline and error states, and drafts kept in
// sessionStorage. Nothing is ever silently truncated.
import { store } from '../scripts/util';
import { readUtm } from '../scripts/utm';

const DRAFT_KEY = 'sr-enquiry-draft';
const MSG_MAX = 2000;
const TIMEOUT_MS = 15000;
const nf = new Intl.NumberFormat('en-GB');
const len = (s: string) => [...s].length; // code points, so an emoji counts once

type FieldName = 'name' | 'organisation' | 'role' | 'email' | 'interest' | 'message' | 'consent';
const DRAFT_FIELDS = ['name', 'organisation', 'role', 'email', 'interest', 'org_type', 'message', 'consent'] as const;

// Sensible email check: one @, no spaces, a dot in the domain, a 2+ letter top-level part.
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)*\.[^\s@.]{2,}$/u;

function validate(name: FieldName, raw: string, checked: boolean): string | null {
  const v = raw.trim();
  const n = len(v);
  switch (name) {
    case 'name':
      if (!n) return 'Please enter your name.';
      if (n < 2) return 'Please enter at least 2 characters for your name.';
      if (n > 80) return `Please shorten your name to 80 characters (it's ${nf.format(n)} now).`;
      return null;
    case 'organisation':
      if (!n) return 'Please enter your organisation.';
      if (n < 2) return 'Please enter at least 2 characters for your organisation.';
      if (n > 120) return `Please shorten the organisation name to 120 characters (it's ${nf.format(n)} now).`;
      return null;
    case 'role':
      if (n > 80) return `Please shorten your role to 80 characters (it's ${nf.format(n)} now).`;
      return null;
    case 'email':
      if (!n) return 'Please enter your email so we can reply.';
      if (n > 254 || !EMAIL_RE.test(v) || v.includes('..')) return "That email doesn't look complete. Check for a missing @ or domain.";
      return null;
    case 'interest':
      return v ? null : "Please choose what you're interested in.";
    case 'message':
      if (!n) return 'Please write a message.';
      if (n < 20) return `Please write at least 20 characters (it's ${nf.format(n)} now).`;
      if (n > MSG_MAX) return `Please shorten your message to 2,000 characters (it's ${nf.format(n)} now).`;
      return null;
    case 'consent':
      return checked ? null : 'Please tick the box so we can reply to you.';
  }
}

const uuid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });

export function init(shell: HTMLElement): void {
  const form = shell.querySelector<HTMLFormElement>('[data-partner-form]');
  const fieldset = form?.querySelector('fieldset');
  if (!form || !fieldset || fieldset.disabled) return;
  const endpoint = shell.dataset.endpoint ?? '';
  const q = <T extends Element>(s: string) => shell.querySelector<T>(s)!;
  const control = (n: string) => form.elements.namedItem(n) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

  const summary = q<HTMLElement>('[data-summary]');
  const summaryH = q<HTMLElement>('[data-summary-h]');
  const summaryList = q<HTMLUListElement>('[data-summary-list]');
  const submit = q<HTMLButtonElement>('[data-submit]');
  const submitLabel = q<HTMLElement>('[data-submit-label]');
  const sendError = q<HTMLElement>('[data-send-error]');
  const offline = q<HTMLElement>('[data-offline]');
  const success = q<HTMLElement>('[data-success]');
  const successH = q<HTMLElement>('[data-success-h]');
  const draftNote = q<HTMLElement>('[data-draft-note]');
  const confirm = q<HTMLDialogElement>('[data-confirm]');
  const clearDialog = q<HTMLDialogElement>('[data-clear-confirm]');
  const counter = q<HTMLElement>('[data-count]');
  const message = control('message') as HTMLTextAreaElement;
  const honeypot = control('website') as HTMLInputElement;

  const touched = new Set<string>();
  let sending = false;
  let idemKey = uuid();

  // ---- hidden attribution fields
  const utm = readUtm();
  form.querySelectorAll<HTMLInputElement>('[data-utm]').forEach((i) => { i.value = utm[i.dataset.utm as keyof typeof utm] ?? ''; });

  // ---- inline errors
  function showError(name: FieldName, msg: string | null) {
    const c = control(name);
    const box = shell.querySelector<HTMLElement>(`[data-field="${name}"] .pf-err`);
    if (msg) c.setAttribute('aria-invalid', 'true'); else c.removeAttribute('aria-invalid');
    if (box) { box.hidden = !msg; box.querySelector('span')!.textContent = msg ?? ''; }
  }
  const check = (name: FieldName) => {
    const c = control(name);
    const msg = validate(name, c.value, (c as HTMLInputElement).checked);
    showError(name, msg);
    return msg;
  };
  (['name', 'organisation', 'role', 'email', 'interest', 'message', 'consent'] as FieldName[]).forEach((n) => {
    const c = control(n);
    c.addEventListener('blur', () => { if (touched.has(n) || c.getAttribute('aria-invalid')) check(n); });
    c.addEventListener('input', () => { touched.add(n); if (c.getAttribute('aria-invalid')) check(n); });
    c.addEventListener('change', () => { touched.add(n); if (n === 'consent' || n === 'interest') check(n); });
  });

  // ---- message counter and auto-grow (6 to 14 rows)
  function updateCounter() {
    const n = len(message.value.trim());
    counter.textContent = `${nf.format(n)} / ${nf.format(MSG_MAX)}`;
    counter.classList.toggle('is-over', n > MSG_MAX);
  }
  function grow() {
    const cs = getComputedStyle(message);
    const lh = parseFloat(cs.lineHeight) || 24;
    const padB = parseFloat(cs.paddingBlockStart) + parseFloat(cs.paddingBlockEnd);
    const borderB = parseFloat(cs.borderBlockStartWidth) + parseFloat(cs.borderBlockEndWidth);
    message.style.blockSize = 'auto';
    const content = message.scrollHeight - padB;
    message.style.blockSize = `${Math.min(Math.max(content, lh * 6), lh * 14) + padB + borderB}px`;
  }
  message.addEventListener('input', () => { updateCounter(); grow(); });

  // ---- drafts (sessionStorage, debounced 300 ms)
  let draftTimer = 0;
  function saveDraft() {
    const data: Record<string, string | boolean> = {};
    for (const k of DRAFT_FIELDS) {
      const c = control(k);
      data[k] = k === 'consent' ? (c as HTMLInputElement).checked : c.value;
    }
    store.set(DRAFT_KEY, JSON.stringify(data), 'session');
  }
  form.addEventListener('input', () => { window.clearTimeout(draftTimer); draftTimer = window.setTimeout(saveDraft, 300); });
  form.addEventListener('change', () => { window.clearTimeout(draftTimer); draftTimer = window.setTimeout(saveDraft, 300); });
  function restoreDraft() {
    let data: Record<string, string | boolean> | null = null;
    try { data = JSON.parse(store.get(DRAFT_KEY, 'session') || 'null'); } catch { data = null; }
    if (!data) return;
    let any = false;
    for (const k of DRAFT_FIELDS) {
      const v = data[k];
      if (v === undefined) continue;
      const c = control(k);
      if (k === 'consent') (c as HTMLInputElement).checked = Boolean(v);
      else c.value = String(v);
      if (v) any = true;
    }
    if (any) draftNote.hidden = false;
  }
  function clearForm() {
    form!.reset();
    store.remove(DRAFT_KEY, 'session');
    (['name', 'organisation', 'role', 'email', 'interest', 'message', 'consent'] as FieldName[]).forEach((n) => showError(n, null));
    form!.querySelectorAll<HTMLInputElement>('[data-utm]').forEach((i) => { i.value = utm[i.dataset.utm as keyof typeof utm] ?? ''; });
    touched.clear();
    summary.hidden = true;
    sendError.hidden = true;
    offline.hidden = true;
    draftNote.hidden = true;
    message.style.blockSize = '';
    updateCounter();
    idemKey = uuid();
  }
  restoreDraft();
  // Browsers may restore field values themselves after Back; refresh derived UI either way.
  window.addEventListener('pageshow', () => { updateCounter(); });
  updateCounter();
  if (message.value) grow();

  // ---- modals (native <dialog>; Esc closes; focus returns to the trigger)
  function openDialog(d: HTMLDialogElement, returnTo: HTMLElement) {
    // Back button closes the modal instead of leaving the page.
    history.pushState({ srModal: true }, '');
    let closedByPop = false;
    const onPop = () => { closedByPop = true; if (d.open) d.close(); };
    window.addEventListener('popstate', onPop, { once: true });
    d.addEventListener('close', () => {
      window.removeEventListener('popstate', onPop);
      if (!closedByPop && history.state?.srModal) history.back();
      returnTo.focus();
    }, { once: true });
    d.showModal();
  }

  q<HTMLButtonElement>('[data-draft-clear]').addEventListener('click', (e) => {
    openDialog(clearDialog, e.currentTarget as HTMLElement);
    q<HTMLElement>('[data-clear-no]').focus();
  });
  q<HTMLButtonElement>('[data-clear-yes]').addEventListener('click', () => { clearDialog.close(); clearForm(); control('name').focus(); });
  q<HTMLButtonElement>('[data-clear-no]').addEventListener('click', () => clearDialog.close());

  // ---- submit
  function validateAll(): { name: FieldName; msg: string }[] {
    const errs: { name: FieldName; msg: string }[] = [];
    (['name', 'organisation', 'role', 'email', 'interest', 'message', 'consent'] as FieldName[]).forEach((n) => {
      const msg = check(n);
      if (msg) errs.push({ name: n, msg });
    });
    return errs;
  }
  function showSummary(errs: { name: FieldName; msg: string }[]) {
    if (!errs.length) { summary.hidden = true; return; }
    summaryH.textContent = errs.length === 1 ? 'There is 1 problem with your enquiry' : `There are ${errs.length} problems with your enquiry`;
    summaryList.replaceChildren(...errs.map((e) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      const id = control(e.name).id;
      a.href = `#${id}`;
      a.textContent = e.msg;
      a.addEventListener('click', (ev) => { ev.preventDefault(); const c = document.getElementById(id); c?.focus(); c?.scrollIntoView({ block: 'center' }); });
      li.append(a);
      return li;
    }));
    summary.hidden = false;
    summary.focus();
  }

  const firstName = () => {
    const n = control('name').value.trim();
    return n.split(/\s+/u)[0] || n;
  };
  function showSuccess() {
    store.remove(DRAFT_KEY, 'session');
    q<HTMLElement>('[data-first-name]').textContent = firstName();
    form!.hidden = true;
    summary.hidden = true;
    draftNote.hidden = true;
    success.hidden = false;
    successH.focus();
  }
  function setSending(on: boolean) {
    sending = on;
    submit.disabled = on;
    submit.classList.toggle('is-sending', on);
    if (on) {
      submitLabel.innerHTML = 'Sending<span class="ellipsis" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span>';
      submit.setAttribute('aria-label', 'Sending');
    } else {
      submitLabel.textContent = 'Send enquiry';
      submit.removeAttribute('aria-label');
    }
  }

  async function send() {
    if (sending) return;
    sendError.hidden = true;
    offline.hidden = true;
    if (!navigator.onLine) { offline.hidden = false; offline.scrollIntoView({ block: 'nearest' }); return; }
    setSending(true);
    const ctrl = new AbortController();
    let wentOffline = false;
    const onOffline = () => { wentOffline = true; ctrl.abort(); };
    window.addEventListener('offline', onOffline, { once: true });
    const timer = window.setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const body = new FormData(form!);
      body.delete('website');
      body.set('idempotency_key', idemKey); // sent in the body: a custom header would need a CORS preflight
      for (const k of ['name', 'organisation', 'role', 'email', 'message']) body.set(k, String(body.get(k) ?? '').trim());
      const res = await fetch(endpoint, { method: 'POST', body, headers: { Accept: 'application/json' }, signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      showSuccess();
    } catch {
      if (wentOffline || !navigator.onLine) offline.hidden = false;
      else sendError.hidden = false;
      (offline.hidden ? sendError : offline).scrollIntoView({ block: 'nearest' });
    } finally {
      window.clearTimeout(timer);
      window.removeEventListener('offline', onOffline);
      setSending(false);
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (sending) return;
    // Honeypot: a bot filled the hidden field. Look successful, send nothing.
    if (honeypot.value.trim()) { showSuccess(); return; }
    const errs = validateAll();
    showSummary(errs);
    if (errs.length) return;
    if (!navigator.onLine) { offline.hidden = false; offline.scrollIntoView({ block: 'nearest' }); return; }
    const v = (n: string) => control(n).value.trim();
    const msg = v('message');
    q<HTMLElement>('[data-review="name"]').textContent = v('name');
    q<HTMLElement>('[data-review="organisation"]').textContent = v('organisation');
    q<HTMLElement>('[data-review="interest"]').textContent = v('interest');
    q<HTMLElement>('[data-review="message"]').textContent = len(msg) > 140 ? `${[...msg].slice(0, 140).join('')}…` : msg;
    openDialog(confirm, submit);
    q<HTMLElement>('[data-confirm-send]').focus();
  });
  q<HTMLButtonElement>('[data-confirm-send]').addEventListener('click', () => {
    if (sending) return;
    confirm.close();
    void send();
  });
  q<HTMLButtonElement>('[data-confirm-edit]').addEventListener('click', () => confirm.close());
  q<HTMLButtonElement>('[data-retry]').addEventListener('click', () => void send());
  window.addEventListener('online', () => { if (!offline.hidden) offline.hidden = true; });

  q<HTMLButtonElement>('[data-again]').addEventListener('click', () => {
    clearForm();
    success.hidden = true;
    form.hidden = false;
    control('name').focus();
  });
}
