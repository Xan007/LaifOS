import type { Species } from './species';
import { createRng, r1 } from './treeMath';

// Coordinates in the mature tree's 360-unit viewBox.
type Mass = [number, number, number, number];
const broad: Mass[] = [
  [166,104,98,58],[93,120,58,42],[257,116,67,45],[213,74,69,48],
  [120,81,65,44],[169,56,55,38],[184,133,54,31],[80,133,44,31],
  [284,122,43,32],[242,99,51,37],[134,106,51,39],[187,82,45,30],
];
const silhouettes: Record<Species, Mass[]> = {
  oak: broad,
  cherry: [
    [185,106,109,54],[99,111,62,43],[274,108,52,44],[237,73,56,40],
    [148,69,61,42],[202,56,44,35],[83,138,43,29],[284,131,38,26],
    [138,124,44,34],[214,111,43,34],[249,88,40,28],[168,88,38,26],
  ],
  olive: [
    [166,119,97,40],[98,121,63,36],[251,113,62,32],[214,85,55,33],
    [111,92,57,32],[166,71,49,30],[72,136,37,24],[281,127,46,26],
    [213,129,48,23],[130,113,51,28],[222,88,38,22],[151,81,37,20],
  ],
  willow: [
    [177,97,101,52],[91,114,49,42],[264,110,49,42],[229,75,55,40],
    [124,76,54,39],[175,57,50,33],[77,117,36,29],[276,113,35,25],
    [217,93,52,35],[132,101,47,31],[182,71,39,29],
  ],
  cypress: [[180,123,54,96],[182,94,45,85],[161,152,33,54],[201,147,34,57],
    [168,109,28,57],[193,102,27,57],[182,68,23,60],[177,158,34,54],[180,112,23,53],[158,170,20,31],[203,166,20,33],[184,174,22,34]],
  poplar: [[180,110,68,85],[153,107,49,64],[208,108,51,65],[180,60,44,46],
    [140,136,41,41],[222,130,42,43],[182,112,48,52]],
};

export function crownScale(count: number) {
  if (count < 12) return .38 + .018 * count;
  if (count < 30) return .596 + .012 * (count - 12);
  return Math.min(1, .812 + .0063 * (count - 30));
}

export function crownDensity(count: number) {
  return Math.min(1, .46 + count * .009);
}

export function crownOpacity(count: number) {
  return Math.min(.62, Math.max(0, count - 7) * .012);
}

export function crownHitTest(kind: Species, count: number) {
  const scale = crownScale(count);
  const radius = scale * crownDensity(count);
  const areas = count < 3 ? [] : silhouettes[kind].map(([x, y, w, h]) => ({
    ...crownPoint(x, y, scale), rx: w * radius + 6, ry: h * radius + 6,
  }));
  return (x: number, y: number) => areas.some(area =>
    ((x - area.x) / area.rx) ** 2 + ((y - area.y) / area.ry) ** 2 <= 1);
}

export function crownPoint(x: number, y: number, scale: number) {
  return { x: 180 + (x - 180) * scale, y: 184 + (y - 184) * scale };
}

const point = (x: number, y: number) => r1(x) + ' ' + r1(y);

function massPath(rx: number, ry: number, rng: () => number, spire: boolean) {
  const steps = spire ? 30 : 20;
  const edge = (angle: number, r: number) => {
    const y = Math.sin(angle);
    const x = Math.cos(angle) * (spire ? .86 + y * .52 : 1);
    return point(rx*x*r, ry*y*r);
  };
  const step = 2*Math.PI/steps;
  let d = 'M' + edge(0,1);
  for (let i=1; i<=steps; i++) {
    const a = step*i;
    const radius = .87 + rng()*.17;
    d += 'Q' + edge(a-step*.55, radius+.22) + ' ' + edge(a,i===steps ? 1 : radius);
  }
  return d+'Z';
}

// Batch small brush marks into paths to keep the number of animated SVG nodes low.
export function crownMasses(kind: Species, seed: string) {
  const rng = createRng('leaves:'+seed);
  const spire = kind === 'cypress';
  return silhouettes[kind].map(([x,y,w,h], index) => {
    const marks = ['', '', ''];
    const petals = kind === 'cherry';
    for (let i=0; i<54; i++) {
      const a = rng()*Math.PI*2;
      const r = Math.sqrt(rng());
      const dy = Math.sin(a)*r;
      const dx = Math.cos(a)*r*(spire ? .8+dy*.53 : 1);
      const length = 3+rng()*5;
      const slant = (spire ? dx : rng()-.5)*length;
      const tip = spire ? length*1.45 : length*.64;
      const start = 'M'+point(dx*w,dy*h);
      const stroke = petals
        ? 'q-5 -2 -2 -4q2 -2 3 1q4 -1 2 2q-1 2 -3 1'
        : 'q'+point(slant*.3-2,-tip*.8)+' '+point(slant,-tip)+'q'+point(-slant*.25+2,tip*.8)+' '+point(-slant,tip);
      marks[dy > .28 ? 0 : i%2+1] += start+stroke+'Z';
    }
    return { x:x+rng()*6-3, y:y+rng()*6-3, d:massPath(w,h,rng,spire), marks, index };
  });
}

export function willowVeils(seed: string) {
  const rng = createRng('willow:'+seed);
  return Array.from({length: 13}, (_,i) => {
    const x = 48+i*22+rng()*6-3;
    const outside = Math.abs(x-180)/135;
    const y = 54 + outside*outside*61;
    const length = (i===6 ? 65 : 64+outside*20) + rng()*32;
    let stems = '';
    const leaves = ['', ''];
    for (let j=0; j<4; j++) {
      const start = j*6-9;
      const bend = (x<180 ? -1 : 1)*(7+rng()*10);
      const height = length*(.65+rng()*.35);
      stems += 'M'+point(start,0)+'q'+point(bend,height*.4)+' '+point(bend*.65,height);
      for (let k=1;k<=10;k++) {
        const t=k/10;
        const px=start+bend*(2*t-1.35*t*t);
        const py=height*(.8*t+.2*t*t);
        const s=(j+k)%2===0 ? 1 : -1;
        const drop=11+rng()*8;
        leaves[j%2]+='M'+point(px,py)+'q'+point(7*s,4)+' '+point(4*s,drop)+'q'+point(-5*s,-7)+' '+point(-4*s,-drop)+'Z';
      }
    }
    return {x,y,stems,leaves};
  });
}
