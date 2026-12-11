"""PostToolUse hook on Edit and Write: runs `npm test` after a change in the engine or the bots.

Why: the agent sees at once that it broke a rule of the game, instead of finding out at PR time.
Exit code 2: tests failed, the end of the output (stderr) goes back to the agent.
"""
import json
import os
import subprocess
import sys

WATCHED = ("/src/engine/", "/src/bots/")


def main():
    try:
        payload = json.load(sys.stdin)
    except json.JSONDecodeError:
        return 0
    path = (payload.get("tool_input") or {}).get("file_path") or ""
    if not any(w in path for w in WATCHED):
        return 0
    root = os.environ.get("CLAUDE_PROJECT_DIR", ".")
    try:
        res = subprocess.run(
            ["npm", "test", "--silent"], cwd=root,
            capture_output=True, text=True, timeout=120,
        )
    except (OSError, subprocess.SubprocessError) as err:
        print(f"Hook tests-moteur : impossible de lancer npm test ({err}).", file=sys.stderr)
        return 2
    if res.returncode == 0:
        return 0
    tail = "\n".join((res.stdout + res.stderr).splitlines()[-40:])
    print(f"Hook tests-moteur : npm test echoue apres la modification de {path}.\n{tail}", file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main())
