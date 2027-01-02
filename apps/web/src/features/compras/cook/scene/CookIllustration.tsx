import { PaintBox, Table } from './Paint';
import { Board } from './MotionParts';
import { SceneLayers } from './SceneLayers';
import { memo, useLayoutEffect, useRef, useState } from 'react';
import type { RecipeStep } from '@laifos/core';
import { Pause, Play } from 'lucide-react';
import { resolveScene, type Scene } from './resolveScene';
import { Pot, Skillet } from './Stove';
import { Bowl } from './Bowl';
import { Appliance, Plate } from './Appliances';
import { Prep } from './Prep';
import './scene.css';

function Drawing({ scene }: { scene: Scene }) {
  switch (scene.action) {
    case 'custom': return scene.surface === 'clear' ? null : <Board/>;
    case 'boil': case 'simmer': case 'steam': return <Pot scene={scene}/>;
    case 'sear': case 'flip': case 'saute': return <Skillet scene={scene}/>;
    case 'knead': case 'roll': case 'slice': case 'peel': case 'grate': case 'press': case 'crush':
      return <Prep scene={scene}/>;
    case 'whisk': case 'mix': case 'pour': case 'season': case 'rinse': case 'drain': case 'sift':
      return <Bowl scene={scene}/>;
    case 'chill': case 'airFry': case 'bake': case 'blend': case 'preheat':
      return <Appliance scene={scene}/>;
    case 'plate': case 'rest': case 'serve': return <Plate scene={scene}/>;
  }
}

const Illustration = memo(function Illustration(scene: Scene) {
  return <PaintBox><g stroke="#573748" strokeOpacity=".76" strokeWidth="2.35" strokeLinejoin="round" strokeLinecap="round"
    transform={scene.hand === 'left' ? 'translate(400 0) scale(-1 1)' : undefined}>
    {(scene.action !== 'custom' || scene.surface !== 'clear') && <Table action={scene.action} vessel={scene.vessel}/>}
    <Drawing scene={scene}/>
    <SceneLayers layers={scene.layers} seconds={scene.seconds} action={scene.action} vessel={scene.vessel} surface={scene.surface}/>
  </g></PaintBox>;
});

interface Props {
  step: RecipeStep;
  paused: boolean;
  toggle: () => void;
}

export const CookIllustration = memo(function CookIllustration(props: Props) {
  return <Sequence key={JSON.stringify(props.step.scene)} {...props}/>;
});

function Sequence({ step, paused, toggle }: Props) {
  const [index, setIndex] = useState(0);
  const extra = step.scene?.then;
  const count = 1 + (extra?.length ?? 0);
  const scene = resolveScene(index ? { ...step, scene: extra?.[index - 1] } : step);
  const key = index + JSON.stringify(scene);
  const ref = useRef<SVGSVGElement>(null);

  useLayoutEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const speed = scene.pace === 'gentle' ? 1.42 : scene.pace === 'brisk' ? .78 : 1;
    // Scale the native SVG timeline once, including negative phase offsets.
    for (const el of svg.querySelectorAll('animate, animateTransform')) {
      if (el.closest('[data-layers]') || el.hasAttribute('data-clock') || el.hasAttribute('data-shot-dur')) continue;
      for (const attr of ['dur', 'begin']) {
        const original = el.getAttribute('data-' + attr) ?? el.getAttribute(attr);
        if (!original) continue;
        el.setAttribute('data-' + attr, original);
        el.setAttribute(attr, parseFloat(original) * speed + 's');
      }
    }
    svg.setCurrentTime?.(0);
    const clock = svg.querySelector('[data-clock]');
    const advance = () => setIndex((current) => (current + 1) % count);
    clock?.addEventListener('endEvent', advance);
    return () => clock?.removeEventListener('endEvent', advance);
  }, [key, scene.pace, count]);

  useLayoutEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    let visible = true;
    const sync = () => {
      if (paused || document.hidden || !visible) svg.pauseAnimations?.();
      else svg.unpauseAnimations?.();
    };
    const observer = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); })
      : null;
    observer?.observe(svg);
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, [key, paused]);

  return <div className="cook-illustration" data-action={scene.action} data-vessel={scene.vessel}>
    <svg key={key} ref={ref} aria-hidden="true" viewBox="0 0 400 216" focusable="false">
      {count > 1 && <animate data-clock="" attributeName="opacity" dur={scene.seconds + 's'}
        values=".78;1;1;.78" keyTimes="0;.04;.96;1"/>}
      <Illustration {...scene}/>
    </svg>
    <button type="button" aria-label={paused ? 'Reproducir ilustración' : 'Pausar ilustración'}
      onClick={toggle}>
      {paused ? <Play size={16}/> : <Pause size={16}/>}
    </button>
  </div>;
}
