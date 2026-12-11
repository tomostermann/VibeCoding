import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Agent worktrees live in .claude/worktrees and contain copies of the tests.
    exclude: [...configDefaults.exclude, ".claude/**"],
  },
});
