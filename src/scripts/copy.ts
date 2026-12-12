// Copy buttons: clipboard from the click handler, fallback selects the text with a hint.
import { isApple } from './util';

export async function copyText(text: string, sourceEl?: HTMLElement | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback: select the text so the visitor can copy it themselves.
    if (sourceEl) {
      const range = document.createRange();
      range.selectNodeContents(sourceEl);
      const sel = getSelection();
      sel?.removeAllRanges(); sel?.addRange(range);
    }
    return false;
  }
}

export function initCopy(): void {
  document.addEventListener('click', async (e) => {
    const btn = (e.target as Element).closest<HTMLButtonElement>('[data-copy], [data-copy-target]');
    if (!btn) return;
    const target = btn.dataset.copyTarget ? document.querySelector<HTMLElement>(btn.dataset.copyTarget) : null;
    // innerText is empty for text inside a closed <details>, so fall back to textContent.
    const text = btn.dataset.copy ?? (target ? ('value' in target ? (target as HTMLTextAreaElement).value : (target.innerText.trim() || target.textContent || '')) : '');
    if (!text) return;
    const ok = await copyText(text, target);
    const status = btn.parentElement?.querySelector<HTMLElement>('[data-copy-status]');
    const label = btn.querySelector<HTMLElement>('[data-copy-label]');
    const original = label?.textContent ?? '';
    if (ok) {
      if (label) label.textContent = 'Copied';
      if (status) status.textContent = 'Copied';
    } else if (status) {
      status.textContent = `Press ${isApple() ? '⌘ C' : 'Ctrl C'} to copy`;
    }
    window.setTimeout(() => {
      if (label) label.textContent = original;
      if (status) status.textContent = '';
    }, 2000);
  });
}
