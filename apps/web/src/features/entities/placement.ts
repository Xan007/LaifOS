import type { Bounds, Platform } from '@laifos/entities';

const ids = new WeakMap<Element, number>();
let serial = 0;
const controls = 'button,[role=button],a,input,textarea,select,[contenteditable=true]';
const ledges = controls + ',article,section,hr,h1,h2,h3,figure,img,video,[role=listitem],li';
export function visiblePlatform(
  r: Pick<DOMRect, 'width' | 'height' | 'top' | 'right' | 'left'>,
  b: Bounds,
  size: number,
) {
  return (
    r.width >= 20 &&
    r.height > 0 &&
    r.top >= b.top + size &&
    r.top < b.height - b.dock &&
    Math.min(b.width, r.right) - Math.max(0, r.left) >= 20
  );
}
export function measureStage(b: Bounds, size: number) {
  const platforms: Platform[] = [];
  const nodes = document.querySelectorAll('main :is(' + ledges + ')');
  for (const node of nodes) {
    const r = node.getBoundingClientRect();
    if (!visiblePlatform(r, b, size) || node.closest('[role=dialog]')) continue;
    if (
      node.closest('[inert],[hidden],[aria-hidden=true]') ||
      !node.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    )
      continue;

    const left = Math.max(0, r.left),
      right = Math.min(b.width, r.right);

    const x = (left + right) / 2,
      y = r.top + Math.min(3, r.height / 2);
    const front = document.elementsFromPoint(x, y).find((el) => !el.closest('.pet,.pet-menu'));
    if (!front || (!node.contains(front) && !front.contains(node))) continue;
    let id = ids.get(node);
    if (id === undefined) {
      id = ++serial;
      ids.set(node, id);
    }
    platforms.push({ id, left, right, top: r.top, bottom: r.bottom });
  }
  platforms.sort((a, b) => a.top - b.top);
  return platforms;
}
