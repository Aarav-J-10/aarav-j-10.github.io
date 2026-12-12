// Photo lightbox: a native <dialog> with the photo and its alt text as the caption.
// Esc closes; focus returns to the trigger.
let dialog: HTMLDialogElement | null = null;

function ensure(): HTMLDialogElement {
  if (dialog) return dialog;
  dialog = document.createElement('dialog');
  dialog.className = 'lb-modal';
  dialog.setAttribute('aria-label', 'Photo');
  dialog.innerHTML = '<div class="lb-head"><button type="button" class="ctl" data-lb-close>Close</button></div><figure class="lb-body"><img alt="" /><figcaption></figcaption></figure>';
  document.body.append(dialog);
  dialog.querySelector('[data-lb-close]')!.addEventListener('click', () => dialog!.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog!.close(); });
  return dialog;
}

/** Largest candidate from an <img>'s srcset (falls back to src). */
export function largestSrc(img: HTMLImageElement): string {
  const set = img.getAttribute('srcset');
  if (!set) return img.currentSrc || img.src;
  let best = img.src, bw = 0;
  for (const part of set.split(',')) {
    const [url, w] = part.trim().split(/\s+/);
    const n = parseInt(w ?? '0', 10);
    if (n > bw) { bw = n; best = url; }
  }
  return best;
}

export function openLightbox(src: string, alt: string, trigger?: HTMLElement | null): void {
  const d = ensure();
  const img = d.querySelector('img')!;
  img.src = src;
  img.alt = alt;
  d.querySelector('figcaption')!.textContent = alt;
  d.addEventListener('close', () => trigger?.focus(), { once: true });
  d.showModal();
  d.querySelector<HTMLElement>('[data-lb-close]')!.focus();
}

export function init(btn: HTMLElement): void {
  btn.addEventListener('click', () => {
    const img = btn.querySelector('img');
    if (!img) return;
    openLightbox(largestSrc(img), img.alt, btn);
  });
}
