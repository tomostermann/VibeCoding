import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const HOOK = resolve(__dirname, "../../.claude/hooks/tests-moteur.py");

let passing: string;
let failing: string;

// A fake project whose `npm test` succeeds or fails, so the hook never runs the real suite.
function fakeProject(testScript: string) {
  const dir = mkdtempSync(join(tmpdir(), "tests-moteur-"));
  writeFileSync(join(dir, "package.json"), JSON.stringify({ scripts: { test: testScript } }));
  return dir;
}

function runHook(projectDir: string, input: string) {
  const res = spawnSync("python3", [HOOK], {
    input,
    encoding: "utf8",
    env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir },
  });
  return { code: res.status, stderr: res.stderr };
}

const edit = (path: string) => JSON.stringify({ tool_input: { file_path: path } });

beforeAll(() => {
  passing = fakeProject("node -e \"process.exit(0)\"");
  failing = fakeProject("node -e \"console.log('RULE BROKEN'); process.exit(1)\"");
});

afterAll(() => {
  rmSync(passing, { recursive: true, force: true });
  rmSync(failing, { recursive: true, force: true });
});

describe("tests-moteur hook", () => {
  it("ignores files outside src/engine and src/bots", () => {
    expect(runHook(failing, edit("/p/README.md")).code).toBe(0);
    expect(runHook(failing, edit("/p/src/ui/page.ts")).code).toBe(0);
  });

  it("passes when the tests pass", () => {
    expect(runHook(passing, edit("/p/src/engine/trick.ts")).code).toBe(0);
  });

  it.each(["/p/src/engine/trick.ts", "/p/src/bots/smart.ts"])(
    "blocks and reports the failure after editing %s",
    (path) => {
      const { code, stderr } = runHook(failing, edit(path));
      expect(code).toBe(2);
      expect(stderr).toContain("tests-moteur");
      expect(stderr).toContain("RULE BROKEN");
    },
  );

  it("ignores input that is not a JSON object", () => {
    expect(runHook(failing, "nope").code).toBe(0);
    expect(runHook(failing, "[1]").code).toBe(0);
  });
});
