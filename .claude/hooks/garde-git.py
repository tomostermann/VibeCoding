"""PreToolUse hook on Bash: refuses the commands forbidden by CLAUDE.md.

Claude Code sends the tool call as JSON on stdin.
Exit code 2: the command is blocked and the message (stderr) goes back to the agent.
Exit code 0: the command is allowed.

This is a safety net on the command text, not a wall: a determined script can get
around it. The real barrier is the branch protection of main and dev on GitHub.
"""
import json
import os
import re
import shlex
import subprocess
import sys

PROTECTED = {"main", "dev"}

# A .env file, but not the secret-free template .env.example (exactly).
ENV_FILE = re.compile(r"(?:^|[\s/=<>\"'`(])\.env(?:\.(?!example(?=$|[\s\"';|&<>)`]))[\w.-]+)?(?=$|[\s\"';|&<>)`])")

# git options that take their value as the next token.
GIT_OPTS_WITH_VALUE = {"-C", "-c", "--git-dir", "--work-tree", "--namespace", "--exec-path"}
PREFIXES = {"env", "command", "sudo", "exec", "nohup", "time"}
ASSIGNMENT = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*=")


def current_branch(cwd=None):
    try:
        out = subprocess.run(
            # symbolic-ref also works on a branch with no commit yet (rev-parse fails there).
            ["git", "symbolic-ref", "--short", "HEAD"],
            capture_output=True, text=True, timeout=5, cwd=cwd,
        )
        return out.stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return ""


def segments(command):
    """Split a shell line into simple commands (on ;, &&, ||, |, newlines, subshells)."""
    for part in re.split(r"&&|\|\||[;|\n()`]|\$\(", command):
        part = part.strip()
        if not part:
            continue
        try:
            tokens = shlex.split(part)
        except ValueError:
            tokens = part.split()
        # Drop leading VAR=value assignments and wrappers such as env or sudo.
        while tokens and (ASSIGNMENT.match(tokens[0]) or tokens[0] in PREFIXES):
            tokens = tokens[1:]
        if tokens:
            tokens[0] = os.path.basename(tokens[0])
            yield tokens


def git_args(tokens):
    """Return (subcommand, args, -C dir) for `git [options] <subcommand> args`."""
    if not tokens or tokens[0] != "git":
        return None, [], None
    i, cwd = 1, None
    while i < len(tokens) and tokens[i].startswith("-"):
        opt = tokens[i]
        if opt in GIT_OPTS_WITH_VALUE:
            if opt == "-C" and i + 1 < len(tokens):
                cwd = tokens[i + 1]
            i += 2
        else:
            i += 1
    if i >= len(tokens):
        return None, [], cwd
    return tokens[i], tokens[i + 1:], cwd


def push_target(ref, branch):
    """The destination branch of a refspec (src:dst, src, :dst)."""
    target = ref.lstrip("+").split(":")[-1]
    target = target.removeprefix("refs/heads/")
    if target in ("HEAD", "@", ""):
        return branch
    return target


def check_push(args, cwd):
    flags = [a for a in args if a.startswith("-")]
    if any(a in ("-f",) or a.startswith("--force") for a in flags):
        return "pas de push force"
    if "--all" in flags or "--mirror" in flags:
        return "pas de push --all ni --mirror (ils touchent main et dev)"
    branch = current_branch(cwd)
    refs = [a for a in args if not a.startswith("-")]
    # refs[0] is the remote; the rest are refspecs.
    for ref in refs[1:]:
        target = push_target(ref, branch)
        if target in PROTECTED:
            return f"pas de push vers {target}, passer par une branche et une PR vers dev"
    if len(refs) <= 1 and branch in PROTECTED:
        return f"pas de push depuis {branch}, passer par une branche et une PR vers dev"
    return None


def check(command):
    if ENV_FILE.search(command):
        return "pas d'acces aux fichiers .env (secrets)"
    for tokens in segments(command):
        if tokens[:3] == ["gh", "pr", "merge"]:
            return "seul l'humain fusionne les PR"
        sub, args, cwd = git_args(tokens)
        if sub == "push":
            reason = check_push(args, cwd)
            if reason:
                return reason
        elif sub in ("merge", "rebase", "commit", "cherry-pick", "revert"):
            branch = current_branch(cwd)
            if branch in PROTECTED:
                return f"pas de {sub} directement sur {branch}, creer une branche et passer par une PR"
    return None


def main():
    try:
        payload = json.load(sys.stdin)
    except json.JSONDecodeError:
        return 0
    tool_input = payload.get("tool_input") if isinstance(payload, dict) else None
    command = tool_input.get("command") if isinstance(tool_input, dict) else None
    if not isinstance(command, str):
        return 0
    reason = check(command)
    if reason:
        print(f"Bloque par le hook garde-git : {reason}.", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
