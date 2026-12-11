import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const HOOK = resolve(__dirname, "../../.claude/hooks/garde-git.py");

let repo: string;

function git(...args: string[]) {
  spawnSync("git", args, { cwd: repo });
}

function runHook(command: string) {
  const res = spawnSync("python3", [HOOK], {
    cwd: repo,
    input: JSON.stringify({ tool_input: { command } }),
    encoding: "utf8",
  });
  return { code: res.status, stderr: res.stderr };
}

beforeAll(() => {
  repo = mkdtempSync(join(tmpdir(), "garde-git-"));
  git("init", "-q", "-b", "main");
});

afterAll(() => rmSync(repo, { recursive: true, force: true }));

describe("garde-git hook", () => {
  describe("on a feature branch", () => {
    beforeAll(() => git("checkout", "-q", "-b", "feature/x"));

    it.each([
      "git push origin main",
      "git push origin dev",
      "git push origin HEAD:main",
      "git push origin feature/x:refs/heads/dev",
      "git push --force origin feature/x",
      "git push -f",
      "git push --force-with-lease origin feature/x",
      "git status && git push origin main",
      "gh pr merge 3 --merge",
      "cat .env",
      "cat ./config/.env.local",
      "grep KEY .env.production",
    ])("blocks %s", (command) => {
      const { code, stderr } = runHook(command);
      expect(code).toBe(2);
      expect(stderr).toContain("garde-git");
    });

    it.each([
      "git status",
      "git push -u origin feature/x",
      "git push -u origin feature/dev-tools",
      "git push",
      "git commit -m 'feat: x'",
      "git merge dev",
      "cat .env.example",
      "npm test",
      "gh pr create --base dev",
      "echo main dev",
    ])("allows %s", (command) => {
      expect(runHook(command).code).toBe(0);
    });
  });

  describe("on a protected branch", () => {
    beforeAll(() => git("checkout", "-q", "-b", "dev"));

    it.each(["git push", "git commit -m 'x'", "git merge feature/x", "git rebase main"])(
      "blocks %s",
      (command) => {
        expect(runHook(command).code).toBe(2);
      },
    );

    it("still allows reading commands", () => {
      expect(runHook("git log --oneline").code).toBe(0);
    });
  });

  it("ignores input that is not JSON", () => {
    const res = spawnSync("python3", [HOOK], { cwd: repo, input: "nope", encoding: "utf8" });
    expect(res.status).toBe(0);
  });
});
