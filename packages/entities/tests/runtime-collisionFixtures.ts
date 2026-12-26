import { EntityProfile } from '../src/index.ts';
const idle = {
  state: 'idle',
  frameCount: 2,
  frameWidth: 256,
  frameHeight: 256,
  fps: 6,
  loop: true,
  spriteBlobId: 'sheet-id',
  projectBlobId: 'project-id',
};
const profile = EntityProfile.parse({
  id: 'test',
  name: 'test',
  active: true,
  movementMode: 'wander',
  scale: 'md',
  autonomyLevel: 'balanced',
  respectDespejar: true,
  clips: { idle },
  dialogues: [{ trigger: 'habit:positive', lines: ['one', 'two'] }],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});
const pc = { width: 1280, height: 800, top: 56, dock: 0 };
const mobile = { width: 390, height: 844, top: 48, dock: 88 };

export { idle, profile, pc, mobile };
