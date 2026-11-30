# git-secret-checker.py
# Simple secret‑like pattern detector for staged files.
# Exits with code 1 if a suspicious line is found, otherwise 0.
import sys, re, subprocess

def is_secret(line: str) -> bool:
    # Detect suspicious base64 or hex strings only when prefixed by common secret keywords.
    if re.search(r'\b(?:SECRET|TOKEN|KEY|PASSWORD)[^=\s]*\s*[:=]\s*[A-Za-z0-9+/]{30,}=*', line):
        return True
    if re.search(r'\b(?:SECRET|TOKEN|KEY|PASSWORD)[^=\s]*\s*[:=]\s*[0-9a-fA-F]{40,}', line):
        return True
    return False

def main():
    # Get list of staged files
    result = subprocess.run(['git', 'diff', '--cached', '--name-only'], capture_output=True, text=True)
    if result.returncode != 0:
        sys.exit(0)  # Not a git repo or no staged files – just exit silently
    files = result.stdout.strip().splitlines()
    for f in files:
        # Read staged file content
        result = subprocess.run(['git', 'show', f':{f}'], capture_output=True, text=True)
        if result.returncode != 0:
            continue
        content = result.stdout.splitlines()
        for i, line in enumerate(content, start=1):
            if is_secret(line):
                print(f'Secret‑like pattern in {f}:{i}')
                sys.exit(1)
    sys.exit(0)

if __name__ == '__main__':
    main()
