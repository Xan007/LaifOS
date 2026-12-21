import { createApp } from "./app.ts";
import { runPushRemindersCron } from "./push-cron.ts";
import type { Env } from "./types.ts";

const app = createApp();

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runPushRemindersCron(env));
  },
};

export { createApp };
