import {TouchHistory, reactsTo} from './command.ts'
import { Speech } from './speech.ts';
import { Elasticity } from './elasticity.ts';
import { Wander } from './wander.ts';
import { Body, clamp, type Bounds } from './physics.ts';
export type { Bounds, Platform } from './physics.ts';
import { motion } from './motion.ts';
import type { EntityProfile, EntityTrigger, EntityState } from './schemas.ts';
import type { AppEvent } from './event-bus.ts';
import type { PetBehaviorConfig } from './behavior.ts';
import { capVelocity, resolveClip, sizes } from './runtime-helpers.ts';

export { resolveClip, sizes } from './runtime-helpers.ts';
export class RuntimeEngine {
  behavior?: PetBehaviorConfig;
  private speech = new Speech();
  set claimSpeech(fn: () => boolean) {
    this.speech.claim = fn;
  }
  private elastic = new Elasticity();
  private body = new Body();
  private wander = new Wander(this.body);
  climb() {
    if (this.quiet || this.held || this.mode !== 'wander') return false;
    this.activity();
    this.until = 0;
    this.wander.climb();
    return true;
  }
  private time = 0;
  private lastAction = 0;
  private reaction: EntityState = 'idle';
  private until = 0;
  private typing = false;
  private comfortUntil = 0;
  private focus = false;
  private clear = false;
  private held = false;
  sleeping = false;
  private impact = -1000;
  private affection = -1000;
  private airborneMs = 0;
  private touches=new TouchHistory()
  mode: EntityProfile['movementMode'];
  pointer(x: number, y: number) {
    this.activity();
    this.wander.pointer(x, y, this.time);
  }
  poke() {
    if (this.quiet) return;
    this.activity();
    this.impact = this.time;
    if (this.touches.repeated(this.time)) this.react('annoyed', 'annoyed');
    else this.react('wave', 'poke');
  }
  jump() {
    if (this.quiet || this.held) return;
    this.activity();
    this.wander.stop();
    this.body.vy = -490;
    this.react('happy');
  }
  constructor(
    private profile: EntityProfile,
    start = 0.12,
    private allowEvent = () => true,
  ) {
    this.mode = profile.movementMode;
    this.sleeping = !!profile.sleeping;
    this.body.x = clamp(start);
  }
  configure(profile: EntityProfile) {
    this.profile = profile;
    this.mode = profile.movementMode;
    this.sleeping = !!profile.sleeping;
  }
  desktop = false;
  away = false;
  private get inactive() {
    return this.desktop ? this.away : this.idleFor >= 180000;
  }
  private get quiet() {
    return this.typing || this.focus || this.clear || this.sleeping;
  }
  activity() {
    this.lastAction = this.time;
  }
  private react(state: EntityState, trigger?: EntityTrigger) {
    if (this.quiet) return;
    this.reaction = state;
    this.until = this.time + 2600;
    const silent = this.behavior?.speechFrequency === 'silent';
    if (trigger) this.speech.say(trigger, this.profile, this.time, silent, this.allowEvent);
  }
  handle(event: AppEvent) {
    // A desktop theme or profile sync also resends these flags.
    if (event.type === 'journal:typing' && this.typing === event.payload.active) return;
    if (event.type === 'ui:despejar' && this.clear === event.payload.active) return;
    this.activity();
    if (this.behavior?.reactions === false && reactsTo(event)) return;
    switch (event.type) {
      case 'entity:command': {
        const { id, action, text } = event.payload;
        if (this.profile.id !== id) return;
        this.sleeping = action === 'sleep';
        if (this.quiet) break;
        if (action === 'speak') this.speech.show(text, 3500, this.time);
        if (action === 'jump') this.jump();
        if (action === 'celebrate') this.react('celebrate');
        if (action === 'left' || action === 'right') {
          this.body.vx = action === 'left' ? -160 : 160;
          this.react('walk');
        }
        break;
      }
      case 'journal:typing':
        this.typing = event.payload.active;
        break;
      case 'ui:despejar':
        this.clear = event.payload.active;
        break;
      case 'focus:started':
        this.focus = true;
        break;
      case 'focus:ended':
        this.focus = false;
        break;
      case 'app:view_changed':
        this.comfortUntil = 0;
        this.typing = false;
        this.focus = false;
        break;
      case 'habit:negative':
        this.react('comfort');
        break;
      case 'emotion:checkin':
        this.comfortUntil = event.payload.valence === 'draining' && !this.clear ? this.time + 2600 : 0;
        if (event.payload.valence === 'draining') {
          this.body.vx = 0;
          this.react('comfort');
          if (this.allowEvent())
            this.speak(this.profile.name === 'Mote' ? 'Aquí me quedo' : 'Me siento contigo');
        } else if (event.payload.valence === 'grounding') {
          this.react('happy');
        }
        break;
      case 'app:unlocked':
        this.react('wave', event.type);
        break;
      case 'plan:completed':
      case 'habit:positive':
        this.react('celebrate', event.type);
        break;
      case 'journal:saved':
        // Autosave can briefly enter typing mode just after a check-in.
        if (this.comfortUntil > this.time) {
          this.react('comfort');
          this.until = this.quiet ? 0 : this.comfortUntil;
          break;
        }
        this.react('happy', event.type);
        break;
      case 'plan:step_done':
        this.react('happy', event.type);
        break;
    }
    if (this.quiet) {
      this.until = this.speech.lineEnd = 0;
      this.held = false;
      this.body.vx = this.body.vy = 0;
    }
  }
  pet() {
    if (this.quiet) return;
    this.activity();
    this.impact = this.affection = this.time;
    this.react('happy', 'touch');
  }
  drag(x: number, y: number, vx = 0, vy = 0) {
    if (this.typing || this.focus || this.clear) return;
    this.sleeping = false;
    this.activity();
    this.held = true;
    this.speech.lineEnd = this.until = 0;
    this.wander.stop();
    this.elastic.pull(vx, vy);
    this.body.drag(x, y);
  }
  release(vx = 0, vy = 0) {
    if (!this.held) return;
    this.held = false;
    this.body.vx = capVelocity(vx);
    this.body.vy = capVelocity(vy);
    if (this.mode !== 'stationary' && Math.abs(vx) < 80 && (this.body.x === 0 || this.body.x === 1)) {
      this.wander.direction = this.body.x < 0.5 ? 1 : -1;
      this.body.vx = 0;
      this.react('peek');
    }
    this.wander.release(this.time);
  }
  makeRoom(dx: number, width: number) {
    if (!this.held && !this.wander.climbing) this.body.makeRoom(dx, width - sizes[this.profile.scale]);
  }
  get available() {
    return !this.quiet && !this.held && !this.inactive;
  }
  get supportId() { return this.body.support?.id; }
  get resting() {
    return this.available && !this.wander.climbing && this.body.grounded && this.until <= this.time;
  }
  get debugPlan() { return this.wander.debugPlan; }
  get idleFor() { return this.time - this.lastAction; }
  get ambientLines() {
    const rule = this.profile.dialogues.find((d) => d.trigger === 'ambient');
    if (rule) return rule.lines;
    if (!this.desktop) return [];
    return this.body.support ? ['Qué buena vista.', 'Aquí me quedo un rato.'] : ['¿Subimos?', 'Voy a dar una vuelta.'];
  }
  speak(text: string) {
    if (!this.available) return;
    if (this.behavior?.speechFrequency === 'silent') return;
    if (!this.speech.show(text, 4200, this.time)) return false;
    this.speech.nextLine = this.speech.lineEnd + 9000;
    return true;
  }
  play(state: 'wave' | 'annoyed' | 'happy' | 'sit', direction = 0, impulse = 0) {
    if (!this.available) return;
    if (direction) this.wander.direction = direction;
    this.impact = this.time;
    if (impulse && this.body.grounded) {
      this.body.vy = -260;
      this.body.vx = impulse;
    }
    this.react(state);
  }
  greet(state: 'wave' | 'happy', direction: number) {
    this.play(state, direction);
    this.until = this.time + 1100;
  }
  tick(ms: number, b: Bounds, reduced = false) {
    this.time += Math.max(0, ms);
    const dt = Math.min(64, Math.max(0, ms)) / 1000;
    const size = sizes[this.profile.scale];
    const width = Math.max(0, b.width - size),
      height = Math.max(0, b.height - size - b.top - b.dock);
    this.wander.jumps = this.behavior?.jumps ?? true;
    this.body.contact = 0;
    let state: EntityState = 'idle';
    if (!this.held) this.body.follow(b, size);
    if (reduced || !this.available || this.mode !== 'wander' || this.until > this.time) this.wander.stop();
    if (this.clear || (this.sleeping && !this.focus && !this.typing)) state = 'sleep';
    else if (this.typing || this.focus) {
      // Autosaves are brief. Don't fling a companion across the workspace.
      const side = this.body.x < 0.5 ? 0 : 1;
      const inset = Math.min(0.1, 24 / Math.max(1, width));
      const distance = side ? 1 - inset - this.body.x : inset - this.body.x;
      const travel = 64 * dt / Math.max(1, width);
      if (reduced) this.body.x = side;
      else if (this.mode === 'wander' && this.behavior?.preset !== 'minimal')
        this.body.x += Math.max(-travel, Math.min(travel, distance));
      state = this.focus ? 'focus' : 'idle';
    } else if (this.held) state = 'dragged';
    else if (this.inactive) state = 'sleep';
    else if (this.until > this.time) state = this.reaction;
    else if (!reduced && this.mode === 'wander' && this.behavior?.preset !== 'minimal')
      state = this.wander.step(this.time, dt, b, size, this.behavior?.activity ?? this.profile.autonomyLevel, this.idleFor);
    else if (this.mode === 'perch' && (this.body.x === 0 || this.body.x === 1)) state = 'peek';
    if (
      !this.held &&
      !this.wander.climbing &&
      this.body.advance(dt, b, size, reduced, this.typing || this.focus || this.clear)
    ) {
      if (this.body.support) {
        this.wander.land(this.time);
      }
    }
    const clip = resolveClip(this.profile, state);
    const age = this.time - this.impact;
    const hearts = this.time - this.affection;
    const flip = this.wander.direction === 1 ? 1 : -1;
    const reactionAge =
      this.until > this.time && state === this.reaction && !this.profile.clips[state]
        ? 2600 - (this.until - this.time)
        : Infinity;
    const shape = this.elastic.step(dt, this.body, this.held, this.profile.elasticity, reduced || this.quiet);
    const transform =
      shape + motion(state, this.time, age, flip, reduced, this.body, this.wander.climbing, reactionAge);
    if (this.body.grounded) this.airborneMs = 0;
    else this.airborneMs += Math.max(0, ms);
    return {
      transform,
      climbing: this.wander.climbing,
      supported: !!this.body.support,
      landed: this.body.contact > 140 && (this.body.grounded || this.body.y === 1),
      hearts: !reduced && !this.quiet && hearts < 850 ? hearts / 850 : -1,
      x: this.body.x * width,
      y: b.top + this.body.y * height,
      state,
      clip,
      facing: this.wander.direction === 1 ? 'right' : 'left',
      hidden: (this.clear && this.profile.respectDespejar) || !this.profile.active || !!this.profile.deletedAt,
      line: this.quiet ? '' : this.speech.current(this.time),
    };
  }
}
