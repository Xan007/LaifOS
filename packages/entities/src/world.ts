import type { RuntimeEngine } from './runtime-engine.ts';
type Actor = { engine: RuntimeEngine; center: number; feet: number; size: number; paused: boolean };
type Encounter = { left: Actor; right: Actor; start: number; fight: boolean; phase: number };
import { behaviors, type PetBehaviorConfig } from './behavior.ts';
export class PetWorld {
  private _surfaces: import('./behavior.ts').PetSurface[] = [];
  surfaceRevision = 0;
  get surfaces() {
    return this._surfaces;
  }
  set surfaces(next: import('./behavior.ts').PetSurface[]) {
    this._surfaces = next;
    this.surfaceRevision++;
  }
  behavior: PetBehaviorConfig = behaviors.calm;
  private speaker?: RuntimeEngine;
  private reserved = 0;
  claim(engine: RuntimeEngine, now: number) {
    if (now < this.reserved && engine !== this.speaker) return false;
    this.speaker = engine;
    this.reserved = now + 4300;
    return true;
  }
  private get interval() {
    return { silent: 600000, low: 600000, normal: 90000, often: 15000 }[this.behavior.speechFrequency];
  }
  private actors = new Map<RuntimeEngine, Actor>();
  private encounter?: Encounter;
  private nextMeeting = 0;
  private nextSpeech = 0;
  private eventAfter = 0;
  allowEvent(now: number) {
    if (now < this.eventAfter) return false;
    this.eventAfter = now + this.interval;
    return true;
  }
  private last = '';
  private lastSpacing = 0;
  private lastTick = -1;
  private now = 0;
  constructor(private random = () => Math.random()) {}
  remove(engine: RuntimeEngine) {
    this.actors.delete(engine);
    if (this.speaker === engine) this.speaker = undefined;
    if (!this.actors.size) {
      this.reserved = 0;
      this.speaker = undefined;
      this.last = '';
    }
    if (this.encounter && [this.encounter.left.engine, this.encounter.right.engine].includes(engine))
      this.end();
  }
  private end() {
    this.encounter = undefined;
    this.nextMeeting = this.now + 45000 + this.random() * 45000;
  }
  private meet(a: Actor, b: Actor, fight: boolean) {
    const [left, right] = a.center <= b.center ? [a, b] : [b, a];
    this.encounter = { left, right, start: this.now, fight, phase: 0 };
    left.engine.play('wave', 1);
    right.engine.play('wave', -1);
  }
  invite(engine: RuntimeEngine, fight = false) {
    const a = this.actors.get(engine);
    if (!this.behavior.social || !a || !engine.available || this.encounter) return false;
    const b = Array.from(this.actors.values())
      .filter(
        (p) =>
          p !== a &&
          !p.paused &&
          p.engine.available &&
          Math.abs(p.feet - a.feet) < 18 &&
          Math.abs(p.center - a.center) < 240,
      )
      .sort((u, v) => Math.abs(u.center - a.center) - Math.abs(v.center - a.center))[0];
    if (!b) return false;
    this.meet(a, b, fight);
    return true;
  }
  sceneFor(engine: RuntimeEngine) {
    const s = this.encounter;
    if (!s || s.phase === 0 || (engine !== s.left.engine && engine !== s.right.engine)) return '';
    return s.fight ? 'scuffle' : 'play';
  }
  private scene() {
    const scene = this.encounter!;
    const { left: a, right: b, start, fight, phase } = scene;
    const elapsed = this.now - start;
    if (
      [a, b].some((p) => p.paused || !p.engine.available) ||
      Math.abs(b.center - a.center) > 270 ||
      Math.abs(a.feet - b.feet) > 85
    ) {
      this.end();
      return;
    }
    if (elapsed > 4200) {
      a.engine.play('sit', 1);
      b.engine.play('happy', -1);
      this.end();
      return;
    }
    if (elapsed < 500 + phase * 810) return;
    const gap = b.center - a.center - (a.size + b.size) * 0.39;
    const speed = Math.max(-145, Math.min(280, gap * 1.7 + (fight ? (phase % 2 ? -80 : 80) : 0)));
    const mood = fight ? 'annoyed' : 'happy';
    if (fight || phase === 0) {
      a.engine.play(mood, 1, speed || 1);
      b.engine.play(mood, -1, -speed || -1);
    } else {
      // Take turns copying the other's hop, then settle side by side.
      const turn = phase % 2 === 1;
      a.engine.play(turn ? 'happy' : 'wave', 1, turn ? speed || 1 : 0);
      b.engine.play(turn ? 'wave' : 'happy', -1, turn ? 0 : -speed || -1);
    }
    scene.phase++;
  }
  private spread(width: number, floor: number, reduced: boolean) {
    const actors = Array.from(this.actors.values())
      .filter((a) => !a.paused && Math.abs(a.feet - floor) < 1 && !this.sceneFor(a.engine))
      .sort((a, b) => a.center - b.center);
    if (actors.length < 2) return;
    const total = actors.reduce((sum, a) => sum + a.size, 0);
    const scale = Math.min(
      0.8,
      Math.max(
        0,
        (width - (actors[0].size + actors.at(-1)!.size) / 2) /
          (total - (actors[0].size + actors.at(-1)!.size) / 2),
      ),
    );
    for (let i = 1; i < actors.length; i++) {
      const a = actors[i - 1],
        b = actors[i];
      const gap = (a.size + b.size) * 0.5 * scale - (b.center - a.center);
      if (gap <= 0) continue;
      const step = Math.min(gap / 2, reduced ? gap : 6);
      a.engine.makeRoom(-step, width);
      b.engine.makeRoom(step, width);
    }
  }
  update(
    engine: RuntimeEngine,
    x: number,
    y: number,
    size: number,
    paused: boolean,
    now: number,
    canTalk: boolean,
    reduced: boolean,
    width = 0,
    floor = 0,
  ) {
    this.now = now;
    let actor = this.actors.get(engine);
    if (!actor) {
      actor = { engine, center: 0, feet: 0, size, paused };
      this.actors.set(engine, actor);
    }
    actor.size = size;
    actor.center = x + size / 2;
    actor.feet = y + size;
    actor.paused = paused;
    if (this.lastTick === now) return;
    this.lastTick = now;
    if (width && this.actors.size > 1 && now - this.lastSpacing >= 48) {
      this.lastSpacing = now;
      this.spread(width, floor, reduced);
    }
    if ((!this.behavior.social || reduced || !canTalk) && this.encounter) this.end();
    if (this.encounter) {
      if (now - this.encounter.start < 250) return;
      this.scene();
      return;
    }
    const idle = engine.idleFor;
    if (!canTalk || paused) return;
    const considerSpeech =
      this.behavior.speechFrequency !== 'silent' && now >= this.reserved &&
      now >= this.eventAfter && now >= this.nextSpeech && idle >= (engine.desktop ? 12000 : 75000);
    if (!considerSpeech && (reduced || now < this.nextMeeting || this.actors.size < 2)) return;
    const group = Array.from(this.actors.values());
    if (group.some((p) => p.paused)) return;
    if (considerSpeech) {
      this.nextSpeech = now + 2500;
      const candidates = group.filter((p) => p.engine.resting &&
        p.engine.idleFor >= (p.engine.desktop ? 12000 : 75000) && p.engine.ambientLines.length);
      if (candidates.length) {
        const others = candidates.filter((p) => p.engine !== this.speaker);
        const pool = others.length ? others : candidates;
        const speaker = pool[Math.floor(this.random() * pool.length)].engine;
        const lines = speaker.ambientLines.filter((line) => line !== this.last);
        const line = lines[Math.floor(this.random() * lines.length)] ?? speaker.ambientLines[0];
        if (speaker.speak(line)) {
          this.last = line;
          this.nextSpeech = now + this.interval * (1 + this.random() * 0.5);
          this.eventAfter = now + this.interval;
          return;
        }
      }
    }
    if (!this.behavior.social || reduced || now < this.nextMeeting || group.length < 2) return;
    this.nextMeeting = now + 800;
    for (const a of group) {
      if (!a.engine.resting || a.engine.mode !== 'wander') continue;
      const b = group.find(
        (p) =>
          p !== a &&
          p.engine.resting &&
          p.engine.mode === 'wander' &&
          Math.abs(a.feet - p.feet) < 8 &&
          a.engine.supportId === p.engine.supportId &&
          Math.abs(a.center - p.center) < (a.size + p.size) * 1.15,
      );
      if (b) {
        this.nextMeeting = now + 12000;
        if (this.random() < (this.behavior.preset === 'maximum' ? 0.9 : 0.4)) {
          if (a.engine.desktop && b.engine.desktop && this.behavior.jumps && this.random() < 0.65) {
            this.meet(a, b, false);
            return;
          }
          a.engine.greet('wave', a.center < b.center ? 1 : -1);
          b.engine.greet('happy', a.center < b.center ? -1 : 1);
          this.nextMeeting = now + (this.behavior.preset === 'maximum' ? 15000 : 45000 + this.random() * 45000);
        }
        break;
      }
    }
  }
}
