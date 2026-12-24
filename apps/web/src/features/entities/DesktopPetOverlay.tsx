import { memo, useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { EntityProfile } from '@laifos/entities';
import {
  usePlatform,
  type DesktopPetPayload,
  type DesktopPetVisualPayload,
  type PetAction,
  type SurfaceDiagnostics,
} from '@laifos/platform';
import { EntityStage } from './EntityStage';
import { DesktopWorld } from './desktopWorld';
import { useDesktopHits } from './hooks/useDesktopHits';
import { drawDebugPlatforms } from './debug/SurfaceDebug';
import { emit } from '../../lib/events';

const DesktopActor = memo(
  function DesktopActor({ pet, world, start }: { pet: DesktopPetPayload; world: DesktopWorld; start: number }) {
    const { windowControl: control } = usePlatform();
    const { repo, profile } = useMemo(() => {
      const controller = new AbortController();
      const sheets = new Map(pet.spritesheet.map(({ state, data }) => [state, data]));
      const repo = {
        signal: controller.signal,
        async getBlob(id: string) {
          const data = sheets.get(id);
          if (!data) throw Error();
          const bytes = atob(data.slice(data.indexOf(',') + 1));
          return Uint8Array.from(bytes, (c) => c.charCodeAt(0));
        },
      };
      const date = new Date(0).toISOString();
      const profile = EntityProfile.parse({
        ...pet,
        active: true,
        createdAt: date,
        updatedAt: date,
        elasticity: pet.elasticity ?? undefined,
        scale: pet.size,
        dialogues: pet.phrases,
        clips: Object.fromEntries(pet.spritesheet.map((c) => [c.state, { ...c, spriteBlobId: c.state }])),
      });
      return { repo, profile };
    }, [pet]);
    function act(action: PetAction) {
      void control.petAction?.(pet.id, action);
    }
    return (
      <EntityStage
        repo={repo}
        world={world}
        profile={profile}
        start={start}
        open={() => act('studio')}
        changeMode={act}
        hide={() => act('hide')}
        desktopAction={act}
        resize={act}
        sleep={(sleeping) => act(sleeping ? 'sleep' : 'wake')}
      />
    );
  },
  (a, b) =>
    a.world === b.world &&
    a.pet.id === b.pet.id &&
    a.pet.size === b.pet.size &&
    a.pet.sleeping === b.pet.sleeping &&
    a.pet.movementMode === b.pet.movementMode &&
    a.pet.autonomyLevel === b.pet.autonomyLevel &&
    a.pet.name === b.pet.name &&
    a.pet.respectDespejar === b.pet.respectDespejar &&
    a.pet.elasticity === b.pet.elasticity &&
    JSON.stringify(a.pet.phrases) === JSON.stringify(b.pet.phrases) &&
    a.pet.spritesheet.length === b.pet.spritesheet.length &&
    a.pet.spritesheet.every((clip, i) => {
      const next = b.pet.spritesheet[i];
      return (
        clip.state === next.state &&
        clip.data === next.data &&
        clip.loop === next.loop &&
        clip.frameCount === next.frameCount &&
        clip.fps === next.fps &&
        clip.frameWidth === next.frameWidth &&
        clip.frameHeight === next.frameHeight
      );
    }),
);
export function DesktopPetOverlay() {
  const { windowControl: control } = usePlatform();
  const [world] = useState(() => new DesktopWorld());
  const [paused, pause] = useState(false);
  const [visual, setVisual] = useState<DesktopPetVisualPayload | null>(null);
  const debugCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debugEnabledRef = useRef(false);
  const diagnosticsRef = useRef<SurfaceDiagnostics | null>(null);
  useDesktopHits(control, !!visual && !paused);
  useLayoutEffect(() => {
    const root = document.documentElement;
    for (const node of [root, document.body, document.getElementById('root')!])
      node.style.background = 'transparent';
    root.classList.add('desktop-stage');
    if (!visual) return;
    world.behavior = visual.options;
    debugEnabledRef.current = !!visual.options.debugPlatforms;
    drawDebugPlatforms(
      debugCanvasRef.current,
      world.surfaces,
      debugEnabledRef.current,
      diagnosticsRef.current,
      world.pets.values(),
    );
    const t = visual.theme;
    root.classList.toggle('dark', t.dark);
    root.style.setProperty('--hue-a', String(t.hue));
    root.style.setProperty('--hue-b', String(t.aura));
    root.style.setProperty('--grad-intensity', String(t.intensity));
    emit('ui:despejar', { active: visual.clear });
    emit('journal:typing', { active: visual.typing });
  }, [visual, world]);
  useEffect(() => {
    const onResize = () => {
      if (debugEnabledRef.current)
        drawDebugPlatforms(
          debugCanvasRef.current,
          world.surfaces,
          true,
          diagnosticsRef.current,
          world.pets.values(),
        );
    };
    window.addEventListener('resize', onResize);
    const stops = [
      control.petSignal?.('paused', (value) => {
        world.paused = value;
        pause(value);
        window.dispatchEvent(new Event('pet-resume'));
      }),
      control.petSignal?.('away', (value) => world.presence(value)),
      control.petSignal?.('surfaces', (shelf) => {
        world.surfaces = shelf;
        if (debugEnabledRef.current)
          drawDebugPlatforms(debugCanvasRef.current, shelf, true, diagnosticsRef.current, world.pets.values());
      }),
      control.petSignal?.('diagnostics', (diag) => {
        diagnosticsRef.current = diag;
        if (debugEnabledRef.current)
          drawDebugPlatforms(debugCanvasRef.current, world.surfaces, true, diag, world.pets.values());
      }),
      control.petSignal?.('bring', (point) => world.bring(point)),
      control.petSignal?.('break', () =>
        [...world.pets.values()].find((p) => p.engine.available)?.engine.speak('¿Una pausa corta?'),
      ),
      control.onDesktopPetReaction((event) => world.react(event)),
      control.onDesktopPetVisual(setVisual),
    ];
    return () => {
      window.removeEventListener('resize', onResize);
      stops.forEach((stop) => stop?.());
    };
  }, [control, world]);
  return (
    <>
      {visual?.options.debugPlatforms && (
        <canvas ref={debugCanvasRef} className="pet-debug-platforms" aria-hidden="true" />
      )}
      {visual?.entities.map((pet, i, all) => (
        <DesktopActor
          key={pet.id}
          pet={pet}
          world={world}
          start={all.length === 1 ? 0.18 : 0.06 + (0.88 * i) / (all.length - 1)}
        />
      )) ?? null}
    </>
  );
}
