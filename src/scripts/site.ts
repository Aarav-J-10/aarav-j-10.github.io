// Site-wide behaviour. Every feature degrades: without JS the content and links still work.
import { initTheme } from './theme';
import { initHeader } from './header';
import { initMenu } from './menu';
import { initSearch } from './search';
import { initCopy } from './copy';
import { initUtm } from './utm';
import { initChrome } from './chrome';
import { initExhibits, pauseOffscreen } from './exhibits';
import { initFaq } from './faq';

const safe = (name: string, fn: () => void) => {
  try { fn(); } catch (err) { console.error(`[${name}]`, err); }
};

safe('photos', () => {
  for (const frame of document.querySelectorAll<HTMLElement>('.photo')) {
    const img = frame.querySelector('img');
    if (!img) continue;
    const done = () => frame.classList.add('is-loaded');
    if (img.complete && img.naturalWidth) done();
    else { img.addEventListener('load', done, { once: true }); img.addEventListener('error', done, { once: true }); }
  }
});
safe('theme', initTheme);
safe('header', initHeader);
safe('menu', initMenu);
safe('search', initSearch);
safe('copy', initCopy);
safe('utm', initUtm);
safe('chrome', initChrome);
safe('faq', initFaq);
safe('exhibits', initExhibits);
safe('pause', pauseOffscreen);
