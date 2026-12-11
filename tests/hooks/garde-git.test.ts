import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const HOOK = resolve(__dirname, "../../.claude/hooks/garde-git.py");

// The file name is split so that this test file can be handled by the hook itself.
const ENV = "." + "env";

let repo: string;

function git(...args: string[]) {
  const res = spawnSync("git", args, { cwd: repo, encoding: "utf8" });
  expect(res.status, `git ${args.join(" ")}: ${res.stderr}`).toBe(0);
}

function runHook(command: string) {
  return runRaw(JSON.stringify({ tool_input: { command } }));
}

function runRaw(input: string) {
  const res = spawnSync("python3", [HOOK], { cwd: repo, input, encoding: "utf8" });
  return { code: res.status, stderr: res.stderr };
}

function expectBlocked(command: string) {
  const { code, stderr } = runHook(command);
  expect(code, command).toBe(2);
  expect(stderr).toContain("garde-git");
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
      "git push origin :dev",
      "git push origin --delete dev",
      "git push --all origin",
      "git push --mirror origin",
      "git push --force origin feature/x",
      "git push -f",
      "git push --force-with-lease origin feature/x",
      "git status && git push origin main",
      "git -C . push origin main",
      "git --git-dir .git push origin main",
      "x=1 git push origin main",
      "env git push origin main",
      "/usr/bin/git push origin main",
      "(git push origin main)",
      "gh pr merge 3 --merge",
      "GH_X=1 gh pr merge 3",
      `cat ${ENV}`,
      `cat ./config/${ENV}.local`,
      `grep KEY ${ENV}.production`,
      `cat ${ENV}.example.local`,
      "cat `echo x` " + ENV + "`",
    ])("blocks %s", expectBlocked);

    it.each([
      "git status",
      "git push -u origin feature/x",
      "git push -u origin feature/dev-tools",
      "git push origin HEAD",
      "git push",
      "git commit -m 'feat: x'",
      "git merge dev",
      `cat ${ENV}.example`,
      "npm test",
      "gh pr create --base dev",
      "echo main dev",
    ])("allows %s", (command) => {
      expect(runHook(command).code, command).toBe(0);
    });
  });

  describe("on a protected branch", () => {
    beforeAll(() => git("checkout", "-q", "-b", "dev"));

    it.each([
      "git push",
      "git push origin HEAD",
      "git push -u origin HEAD",
      "git push origin @",
      "git commit -m 'x'",
      "git merge feature/x",
      "git rebase main",
      "git cherry-pick abc123",
      "git revert abc123",
    ])("blocks %s", expectBlocked);

    it("still allows reading commands", () => {
      expect(runHook("git log --oneline").code).toBe(0);
    });
  });

  it("ignores input that is not JSON", () => {
    expect(runRaw("nope").code).toBe(0);
  });

  it("does not crash on JSON that is not an object", () => {
    expect(runRaw("[1]").code).toBe(0);
    expect(runRaw('{"tool_input": "x"}').code).toBe(0);
  });
});
