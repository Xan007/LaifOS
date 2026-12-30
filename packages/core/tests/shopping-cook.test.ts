import { describe, expect, it } from 'vitest';
import {
  advanceTimerRound,
  checkTimerReminders,
  computeSmartExtendSeconds,
  cookProgressKey,
  createTimer,
  createTimerSeconds,
  deriveRecipeTracks,
  detectStepMinutes,
  detectStepTimers,
  extendTimer,
  findParallelSuggestion,
  formatShortDelta,
  formatTimerMs,
  mergeCookCoachMessages,
  pruneStaleTimers,
  recipeStepSchema,
  remainingTimerMs,
  resetTimer,
  resolveStepDependencies,
  scaleIngredientLabel,
  stepIngredients,
  stepRemindersToTimerReminders,
  toggleTimer,
} from '../src/index.ts';

describe('shopping cook mode helpers', () => {
  it('detects explicit durationMinutes or parses durations from text', () => {
    expect(detectStepMinutes({ text: 'Cocinar 12 min', durationMinutes: 8 })).toBe(8);
    expect(detectStepMinutes({ text: 'Hierve la pasta durante 8 minutos' })).toBe(8);
    expect(detectStepMinutes({ text: 'Sofríe de 5-7 min a fuego medio' })).toBe(7);
    expect(detectStepMinutes({ text: 'Deja reposar 1 hora' })).toBe(60);
    expect(detectStepMinutes({ text: 'Sirve inmediatamente' })).toBeUndefined();
  });

  it('returns explicit step ingredients or matches legacy steps against group items', () => {
    const items = [
      { name: 'Mantequilla', quantity: 20, unit: 'g' as const, aisle: 'lacteos' as const },
      { name: 'Parmesano', quantity: 60, unit: 'g' as const, aisle: 'lacteos' as const },
    ];
    expect(
      stepIngredients({ text: 'Agrega todo', ingredients: ['20 g mantequilla'] }, items),
    ).toEqual(['20 g mantequilla']);
    expect(stepIngredients({ text: 'Derrite la mantequilla en sartén' }, items)).toEqual([
      '20 g Mantequilla',
    ]);
  });

  it('manages multiple timers with pause/resume and formatting', () => {
    const now = 1_000_000;
    const t1 = createTimer('t1', 'Pasta', 8, now);
    const t2 = createTimer('t2', 'Salsa', 3, now);
    expect(remainingTimerMs(t1, now + 60_000)).toBe(420_000);
    expect(formatTimerMs(remainingTimerMs(t2, now + 30_000))).toBe('02:30');

    const paused = toggleTimer(t1, now + 60_000);
    expect(paused.pausedRemainingMs).toBe(420_000);
    expect(remainingTimerMs(paused, now + 180_000)).toBe(420_000);

    const resumed = toggleTimer(paused, now + 180_000);
    expect(resumed.pausedRemainingMs).toBeUndefined();
    expect(remainingTimerMs(resumed, now + 240_000)).toBe(360_000);
  });

  it('validates extended recipeStepSchema and keeps backward compatibility', () => {
    expect(recipeStepSchema.parse({ id: 's1', text: 'Hierve agua' }).title).toBeUndefined();
    const rich = recipeStepSchema.parse({
      id: 's2',
      title: 'Sofreír ajo',
      text: 'Sofríe el ajo sin dorarlo.',
      ingredients: ['20 g mantequilla', '2 dientes de ajo'],
      visualCue: 'Huele a ajo y burbujea suave',
      durationMinutes: 2,
    });
    expect(rich.visualCue).toBe('Huele a ajo y burbujea suave');
    expect(scaleIngredientLabel(200, 'g', 'pasta', 1.5)).toBe('300 g pasta');
    expect(cookProgressKey('rec-1')).toBe('laifos:cook-progress:rec-1');
  });

  it('detects natural phrases, seconds, ranges, compound hours, per-side cues in chronological order, and manages reset/prune', () => {
    const multi = detectStepTimers(
      { text: 'Sofríe el ajo 30 segundos, dora 3 min por lado y cocina 1 hora 15 min tapado.' },
      'Guiso',
    );
    expect(multi.map((t) => ({ seconds: t.seconds, shortLabel: t.shortLabel, perSide: t.perSide }))).toEqual([
      { seconds: 30, shortLabel: '30 s', perSide: undefined },
      { seconds: 180, shortLabel: '3 min / lado', perSide: true },
      { seconds: 4500, shortLabel: '1 h 15 min', perSide: undefined },
    ]);

    const natural = detectStepTimers(
      { text: 'Bate un minuto, reposa media hora y calienta 1 min 30 s antes de servir.' },
      'Masa',
    );
    expect(natural.map((t) => t.seconds)).toEqual([60, 1800, 90]);

    const range = detectStepTimers({ text: 'Hornea de 8 a 10 minutos hasta dorar.' }, 'Horno');
    expect(range).toEqual([
      expect.objectContaining({ seconds: 480, maxSeconds: 600, shortLabel: '8–10 min' }),
    ]);

    const now = 5_000_000;
    const t = createTimerSeconds('t-hour', 'Estofado', 5400, now, 'step-1');
    expect(formatTimerMs(remainingTimerMs(t, now))).toBe('1:30:00');

    // Extending a finished timer restarts it smoothly with +1 min
    const expiredAt = now + 5_500_000;
    expect(remainingTimerMs(t, expiredAt)).toBe(0);
    const extended = extendTimer(t, 60, expiredAt);
    expect(remainingTimerMs(extended, expiredAt)).toBe(60_000);

    // Resetting restores original duration (e.g. second side of a steak)
    const restarted = resetTimer(t, expiredAt);
    expect(remainingTimerMs(restarted, expiredAt)).toBe(5_400_000);

    // Stale timers expired > 30 min ago are pruned automatically; paused timers survive
    const stale = createTimerSeconds('old', 'Viejo', 60, now - 3_600_000);
    const pausedOld = toggleTimer(stale, now - 3_570_000);
    const fresh = createTimerSeconds('fresh', 'Pasta', 300, now);
    expect(pruneStaleTimers([stale, pausedOld, fresh], now).map((x) => x.id)).toEqual(['old', 'fresh']);
  });

  it('supports N parallel tracks, dependencies, parallel suggestions, mid-way reminders, and coach message merge', () => {
    const steps = [
      recipeStepSchema.parse({
        id: 'boil',
        title: 'Hervir agua',
        text: 'Pon 2 L de agua a hervir.',
        track: 'Olla',
        kind: 'passive',
        durationMinutes: 6,
        parallelWith: ['saute'],
        reminders: [{ atSeconds: 180, message: 'Revisa el hervor' }],
      }),
      recipeStepSchema.parse({
        id: 'saute',
        title: 'Sofreír ajo',
        text: 'Sofríe ajo con cuidado.',
        track: 'Sartén',
        kind: 'active',
        durationSeconds: 45,
        timerLabel: 'Ajo suave',
      }),
      recipeStepSchema.parse({
        id: 'pasta',
        title: 'Echar pasta',
        text: 'Agrega la pasta al agua hirviendo.',
        track: 'Olla',
        kind: 'passive',
        dependsOn: ['boil'],
        durationMinutes: 8,
      }),
      recipeStepSchema.parse({
        id: 'bake',
        title: 'Tostar pan',
        text: 'Tuesta pan de ajo.',
        track: 'Horno',
        kind: 'passive',
        durationMinutes: 5,
      }),
    ];

    // Derives 3 distinct parallel tracks automatically
    const tracks = deriveRecipeTracks({ steps });
    expect(tracks.map((t) => t.label)).toEqual(['Olla', 'Sartén', 'Horno']);

    // Explicit durationSeconds + custom timerLabel + reminders converted
    const ajoTimers = detectStepTimers(steps[1]!);
    expect(ajoTimers[0]).toMatchObject({ seconds: 45, label: 'Ajo suave', track: 'Sartén' });

    const now = 10_000_000;
    const boilTimer = createTimerSeconds('t-boil', 'Agua', 360, now, 'boil', {
      track: 'Olla',
      reminders: stepRemindersToTimerReminders([
        { atSeconds: 120, message: 'Revuelve' },
        { beforeEndSeconds: 60, message: 'Ya casi hierve' },
      ]),
    });

    // While boil is running, pasta dependency is waiting with live remaining time
    const waitingDep = resolveStepDependencies(steps[2]!, steps, [], [boilTimer], now + 60_000);
    expect(waitingDep.ready).toBe(false);
    expect(waitingDep.waiting[0]).toMatchObject({ stepId: 'boil', running: true, remainingMs: 300_000 });

    // Suggests 'saute' (on Sartén) while 'boil' (on Olla) runs
    const suggestion = findParallelSuggestion(steps, steps[0]!, [], [boilTimer], now + 60_000);
    expect(suggestion?.step.id).toBe('saute');

    // Mid-way reminder triggers at elapsed 120s exactly once
    const at120 = checkTimerReminders([boilTimer], now + 120_000);
    expect(at120.changed).toBe(true);
    expect(at120.triggered.map((x) => x.reminder.message)).toEqual(['Revuelve']);
    const at125 = checkTimerReminders(at120.updatedTimers, now + 125_000);
    expect(at125.changed).toBe(false);

    // Before-end reminder triggers when 60s left
    const at300 = checkTimerReminders(at120.updatedTimers, now + 300_000);
    expect(at300.triggered.map((x) => x.reminder.message)).toEqual(['Ya casi hierve']);

    // Once boil timer reaches 0, pasta dependency becomes ready automatically!
    const readyDep = resolveStepDependencies(steps[2]!, steps, [], [boilTimer], now + 365_000);
    expect(readyDep.ready).toBe(true);
    expect(readyDep.completedLabels).toEqual(['Hervir agua']);
    const visualSteps = [{ ...steps[0]!, visualCue: 'Burbujas' }, ...steps.slice(1)];
    expect(resolveStepDependencies(steps[2]!, visualSteps, [], [boilTimer], now + 365_000).ready).toBe(false);
    expect(resolveStepDependencies(steps[2]!, visualSteps, ['boil'], [], now + 365_000).ready).toBe(true);

    // Smart extend seconds adapt to dish duration & honor explicit AI value
    expect(computeSmartExtendSeconds(45)).toBe(30);
    expect(computeSmartExtendSeconds(240)).toBe(60);
    expect(computeSmartExtendSeconds(540)).toBe(120);
    expect(computeSmartExtendSeconds(1200)).toBe(300);
    expect(computeSmartExtendSeconds(3600)).toBe(600);
    expect(computeSmartExtendSeconds({ totalMs: 600_000, smartExtendSeconds: 180 })).toBe(180);
    expect(formatShortDelta(30)).toBe('+30s');
    expect(formatShortDelta(120)).toBe('+2m');

    // Multi-round / per-side timer advances cleanly from Lado 1/2 to Lado 2/2
    const steak = createTimerSeconds('t-steak', 'Pollo', 240, now, 's2', {
      roundTotal: 2,
      roundLabel: 'Lado',
      smartExtendSeconds: 60,
    });
    expect(steak.roundCurrent).toBe(1);
    expect(steak.roundTotal).toBe(2);
    const side2 = advanceTimerRound(steak, now + 245_000);
    const needsBothSides = { dependsOn: ['s2'] };
    expect(resolveStepDependencies(needsBothSides, steps, [], [steak], now + 245_000).ready).toBe(false);
    expect(resolveStepDependencies(needsBothSides, steps, [], [side2], now + 486_000).ready).toBe(true);
    expect(resolveStepDependencies(needsBothSides, steps, [], [steak, side2], now + 486_000).ready).toBe(false);
    const paused = toggleTimer(boilTimer, now + 1_000);
    expect(findParallelSuggestion(steps, steps[1]!, [], [paused], now + 2_000)?.step.id).toBe('bake');
    expect(side2.roundCurrent).toBe(2);
    expect(remainingTimerMs(side2, now + 245_000)).toBe(240_000);

    // Coach message merge keeps local dismissals and adds new Gemini messages
    const merged = mergeCookCoachMessages(
      [{ id: 'm1', text: 'Uno', tone: 'info', source: 'gemini', createdAt: '2026-01-01T10:00:00Z', dismissedAt: '2026-01-01T10:01:00Z' }],
      [
        { id: 'm1', text: 'Uno', tone: 'info', source: 'gemini', createdAt: '2026-01-01T10:00:00Z' },
        { id: 'm2', text: 'Baja el fuego', tone: 'warning', speak: true, source: 'gemini', createdAt: '2026-01-01T10:02:00Z' },
      ],
    );
    expect(merged).toHaveLength(2);
    expect(merged[0]?.dismissedAt).toBe('2026-01-01T10:01:00Z');
    expect(merged[1]?.text).toBe('Baja el fuego');
  });
});
