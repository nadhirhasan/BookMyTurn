// Finds anything drawn past the left or right edge of the screen, the way content gets cut off on a
// phone. Sideways scrollers (chip rows, galleries, tables) are allowed to extend; their contents are skipped.
import type { Page } from '@playwright/test';

export type Clip = { where: string; what: string; left: number; right: number; width: number };

export async function clippedElements(page: Page, where: string): Promise<Clip[]> {
  const found = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const scrollsSideways = (el: Element | null): boolean => {
      for (let p = el?.parentElement; p; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && p.scrollWidth > p.clientWidth + 1) return true;
      }
      return false;
    };
    const out: { what: string; left: number; right: number; width: number }[] = [];
    for (const el of Array.from(document.querySelectorAll('body *'))) {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
      if ((el as HTMLElement).closest('[aria-hidden="true"]')) continue;
      // Maps pan under a clipping frame: their tiles always extend past it.
      if ((el as HTMLElement).closest('.leaflet-container')) continue;
      if (r.left >= -1 && r.right <= vw + 1) continue;
      if (scrollsSideways(el)) continue;
      // Decorative shapes (no text, not a control) may be clipped by their card on purpose.
      // Text, images and controls past the edge are cut off, whoever clips them.
      const meaningful = !!(el.textContent || '').trim() || el.matches('img,input,textarea,[role],[aria-label]');
      if (!meaningful) continue;
      // Report only the outermost offender: skip children of an element already reported.
      const parent = el.parentElement?.getBoundingClientRect();
      if (parent && (parent.left < -1 || parent.right > vw + 1) && !scrollsSideways(el.parentElement)) continue;
      const label = el.getAttribute('aria-label') || (el.textContent || '').trim().replace(/\s+/g, ' ');
      out.push({ what: `${el.tagName.toLowerCase()}${el.getAttribute('role') ? `[${el.getAttribute('role')}]` : ''} "${label.slice(0, 60)}"`, left: Math.round(r.left), right: Math.round(r.right), width: vw });
    }
    return out;
  });
  return found.map(f => ({ where, ...f }));
}
