import { PetWorld, type RuntimeEngine, type WindowShelf } from '@laifos/entities';
import type { DesktopPetReactionEvent } from '@laifos/platform';
import { emit } from '../../lib/events';
export class DesktopWorld extends PetWorld {
  shelf: WindowShelf | null = null;
  away = false;
  paused = false;
  pets = new Map<string, { engine: RuntimeEngine; size: number }>();
  bring([x, y]: [number, number]) {
    const group = [...this.pets.values()];
    const width = group.reduce((sum, p) => sum + p.size, 0);
    let left = Math.max(0, Math.min(innerWidth - width, x - width / 2));
    for (const { engine, size } of group) {
      engine.drag(left / Math.max(1, innerWidth - size), (y - size) / Math.max(1, innerHeight - size));
      engine.release();
      left += size;
    }
  }
  presence(value: boolean) {
    this.away = value;
    for (const { engine } of this.pets.values()) {
      engine.away = value;
      if (!value) {
        engine.activity();
        engine.play('wave');
      }
    }
  }
  react({ kind, id }: DesktopPetReactionEvent) {
    if (kind === 'journal:typing' || kind === 'journal:idle') {
      emit('journal:typing', { active: kind === 'journal:typing' });
      return;
    }
    if (kind === 'happy' || kind === 'comfort' || kind === 'emotion:checkin') {
      emit('emotion:checkin', {
        emotion: '',
        valence: kind === 'happy' ? 'grounding' : kind === 'comfort' ? 'draining' : 'neutral',
      });
      return;
    }
    if (id) {
      const engine = this.pets.get(id)?.engine;
      if (!engine) return;
      engine.activity();
      engine.sleeping = kind === 'sleep';
      if (kind === 'jump') engine.jump();
      if (kind === 'climb') engine.climb();
      if (kind === 'wave' || kind === 'sit') engine.play(kind);
      if (kind === 'pet') engine.pet();
      if (kind === 'play' || kind === 'fight') this.invite(engine, kind === 'fight');
      if (kind === 'left' || kind === 'right' || kind === 'celebrate')
        emit('entity:command', { id, action: kind, text: '' });
      return;
    }
    if (kind === 'plan:step') emit('plan:step_done');
    if (
      kind === 'habit:positive' ||
      kind === 'habit:negative' ||
      kind === 'journal:saved' ||
      kind === 'app:unlocked' ||
      kind === 'focus:started' ||
      kind === 'focus:ended' ||
      kind === 'plan:completed'
    )
      emit(kind);
  }
}
