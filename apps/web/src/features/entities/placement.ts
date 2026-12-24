import type { Bounds, PetSurface } from '@laifos/entities';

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
  const platforms: PetSurface[] = [];
  const nodes = document.querySelectorAll(
    'main :is(' + ledges + '),[data-pet-surface],.app-frame>header,.tiptap',
  );
  for (const node of nodes) {
    const r = node.getBoundingClientRect();
    if (!visiblePlatform(r, b, size) || node.closest('[role=dialog],.pet,.pet-menu')) continue;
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
    platforms.push({ kind: 'laifos_dom', id, left, right, top: r.top, bottom: r.bottom });
  }
  platforms.sort((a, b) => a.top - b.top);
  return distributeSurfaces(platforms, b);
}

export function distributeSurfaces(platforms: PetSurface[], b: Bounds) {
  if (platforms.length <= 160) return platforms;
  const cells = Array.from({ length: 32 }, () => [] as PetSurface[]);
  for (const p of platforms) {
    const x = Math.min(7, Math.max(0, Math.floor(((p.left + p.right) * 4) / Math.max(1, b.width))));
    const y = Math.min(3, Math.max(0, Math.floor((p.top * 4) / Math.max(1, b.height))));
    cells[y * 8 + x].push(p);
  }
  const selected: PetSurface[] = [];
  for (let i = 0; selected.length < 160; i++) {
    for (const cell of cells) {
      if (cell[i]) selected.push(cell[i]);
      if (selected.length === 160) break;
    }
  }
  return selected.sort((a, b) => a.top - b.top);
}

export function observeSurfaces(send: (items: PetSurface[]) => void) {
  let timer = 0,
    last = '';
  function sample() {
    timer = 0;
    const items = document.hidden
      ? []
      : measureStage({ width: innerWidth, height: innerHeight, top: 0, dock: 0 }, 0);
    const key = JSON.stringify(items);
    if (key !== last) {
      last = key;
      send(items);
    }
  }
  function schedule() {
    if (!timer && !document.hidden) timer = window.setTimeout(sample, 250);
  }
  const resize = new ResizeObserver(schedule);
  resize.observe(document.body);
  const mutations = new MutationObserver((records) => {
    if (records.some((r) => !(r.target instanceof Element && r.target.closest('.pet,.pet-menu')))) schedule();
  });
  mutations.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['class', 'hidden', 'open'],
  });
  window.addEventListener('scroll', schedule, true);
  window.addEventListener('resize', schedule);
  document.addEventListener('visibilitychange', schedule);
  schedule();
  return () => {
    clearTimeout(timer);
    resize.disconnect();
    mutations.disconnect();
    window.removeEventListener('scroll', schedule, true);
    window.removeEventListener('resize', schedule);
    document.removeEventListener('visibilitychange', schedule);
  };
}
