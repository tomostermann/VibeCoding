"""PreToolUse hook on Bash: refuses the commands forbidden by CLAUDE.md.

Claude Code sends the tool call as JSON on stdin.
Exit code 2: the command is blocked and the message (stderr) goes back to the agent.
Exit code 0: the command is allowed.
"""
import json
import re
import shlex
import subprocess
import sys

PROTECTED = {"main", "dev"}

# A .env file, but not the secret-free template .env.example.
ENV_FILE = re.compile(r"(?:^|[\s/=<>\"'])\.env(?:\.(?!example\b)[\w-]+)?(?=$|[\s\"';|&<>)])")


def current_branch():
    try:
        out = subprocess.run(
            # symbolic-ref also works on a branch with no commit yet (rev-parse fails there).
            ["git", "symbolic-ref", "--short", "HEAD"],
            capture_output=True, text=True, timeout=5,
        )
        return out.stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return ""


def segments(command):
    """Split a shell line into simple commands (on ;, &&, ||, |, newlines)."""
    for part in re.split(r"&&|\|\||[;|\n]", command):
        part = part.strip()
        if not part:
            continue
        try:
            yield shlex.split(part)
        except ValueError:
            yield part.split()


def git_args(tokens):
    """Return the arguments after `git <subcommand>`, skipping `git -C dir`."""
    if not tokens or tokens[0] != "git":
        return None, []
    i = 1
    while i < len(tokens) and tokens[i].startswith("-"):
        i += 2 if tokens[i] in ("-C", "-c") else 1
    if i >= len(tokens):
        return None, []
    return tokens[i], tokens[i + 1:]


def check_push(args):
    if any(a in ("--force", "-f", "--force-with-lease") or a.startswith("--force") for a in args):
        return "pas de push force"
    refs = [a for a in args if not a.startswith("-")]
    # refs[0] is the remote; the rest are refspecs.
    for ref in refs[1:]:
        target = ref.split(":")[-1].removeprefix("refs/heads/").lstrip("+")
        if target in PROTECTED:
            return f"pas de push vers {target}, passer par une branche et une PR vers dev"
    if len(refs) <= 1 and current_branch() in PROTECTED:
        return f"pas de push depuis {current_branch()}, passer par une branche et une PR vers dev"
    return None


def check(command):
    if ENV_FILE.search(command):
        return "pas d'acces aux fichiers .env (secrets)"
    for tokens in segments(command):
        if tokens[:3] == ["gh", "pr", "merge"]:
            return "seul l'humain fusionne les PR"
        sub, args = git_args(tokens)
        if sub == "push":
            reason = check_push(args)
            if reason:
                return reason
        if sub in ("merge", "rebase") and current_branch() in PROTECTED:
            return f"pas de {sub} sur {current_branch()}, passer par une PR"
        if sub in ("commit", "cherry-pick", "revert") and current_branch() in PROTECTED:
            return f"pas de {sub} directement sur {current_branch()}, creer une branche"
    return None


def main():
    try:
        payload = json.load(sys.stdin)
    except json.JSONDecodeError:
        return 0
    command = (payload.get("tool_input") or {}).get("command") or ""
    reason = check(command)
    if reason:
        print(f"Bloque par le hook garde-git : {reason}.", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
