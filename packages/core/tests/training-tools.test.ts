import { describe, expect, it } from "vitest";
import { LaifOSActionRegistry } from "../src/ai/tools/index.ts";
import { selectToolsForTurn } from "../src/ai/tools/selection.ts";

describe("training AI tools", () => {
  it("selects training tools when the user asks about calisthenics or workout routines", () => {
    const picked = selectToolsForTurn(LaifOSActionRegistry, [
      { role: "user", content: "nono me refiero a las rutinas en calistenia en el modulo de entreno" },
    ]);
    const names = picked.map((t) => t.name);
    expect(names).toContain("list_training_routines");
    expect(names).toContain("list_training_exercises");
    expect(names).toContain("list_training_sessions");
    expect(names).toContain("update_training_routine");
    expect(names).toContain("create_training_routine");
  });
});
