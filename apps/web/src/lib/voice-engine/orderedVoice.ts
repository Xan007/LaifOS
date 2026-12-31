// A scheduler belongs to one ordered provider pair. No cue text or keys are retained.
export function createVoiceSchedule(delayMs: number, deadlineMs?: number) {
  let parallelUntil = 0;
  return async function run<T>(
    targets: readonly T[],
    parent: AbortSignal,
    attempt: (target: T, signal: AbortSignal, claim: () => boolean) => Promise<boolean>,
  ): Promise<T | undefined> {
    if (parent.aborted || !targets.length) return;
    return new Promise(resolve => {
      const controllers: AbortController[] = [];
      let winner = -1;
      let pending = 0;
      let done = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let slow = false;
      const deadline = deadlineMs === undefined ? undefined : setTimeout(() => finish(), deadlineMs);
      const finish = (index = -1) => {
        if (done) return;
        done = true;
        clearTimeout(deadline);
        clearTimeout(timer);
        parent.removeEventListener('abort', cancel);
        controllers.forEach((controller, i) => { if (i !== index) controller.abort(); });
        resolve(index < 0 ? undefined : targets[index]);
      };
      const cancel = () => finish();
      parent.addEventListener('abort', cancel, { once: true });
      function launch() {
        if (done || winner >= 0) return;
        clearTimeout(timer);
        const index = controllers.length;
        if (index >= targets.length) {
          if (!pending) finish();
          return;
        }
        const controller = new AbortController();
        controllers.push(controller);
        pending++;
        const claim = () => {
          if (done || controller.signal.aborted) return false;
          if (winner >= 0) return winner === index;
          winner = index;
          clearTimeout(deadline);
          if (!index) parallelUntil = 0;
          else if (slow && index === 1) parallelUntil = Date.now() + 60_000;
          clearTimeout(timer);
          controllers.forEach((other, i) => { if (i !== index) other.abort(); });
          return true;
        };
        if (index + 1 < targets.length) {
          timer = setTimeout(() => { slow = true; launch(); }, delayMs);
        }
        const settle = (ok: boolean) => {
          pending--;
          if (done || controller.signal.aborted) return;
          if (ok && claim()) finish(index);
          else if (winner === index) finish();
          else if (!pending || index === controllers.length - 1) launch();
        };
        void (async () => attempt(targets[index]!, controller.signal, claim))().then(settle, () => settle(false));
      }
      launch();
      if (targets.length > 1 && Date.now() < parallelUntil) {
        slow = true;
        launch();
      }
    });
  };
}
