// docker-guard.ts
// Simple MCP plug‑in that warns when a Docker container is started with the
// --privileged flag, which reduces host isolation.
export function guard(args: string[]): string | null {
  if (args.includes('--privileged')) {
    const warning = '⚠️  Docker container launched with --privileged! This reduces host security.';
    console.warn(warning);
    return warning;
  }
  return null;
}
