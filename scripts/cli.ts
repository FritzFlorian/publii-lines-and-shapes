// Small helpers shared by the CLI scripts.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { execFileSync } from "node:child_process";

export function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

// Explicit opt-in: only an interactive "y"/"yes" proceeds.
export async function confirm(question: string): Promise<boolean> {
  if (!process.stdin.isTTY) return false;
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const answer = await rl.question(question);
  rl.close();
  return /^y(es)?$/i.test(answer.trim());
}

// The command's trimmed stdout, or undefined if it fails.
export function tryExec(cmd: string, args: string[]): string | undefined {
  try {
    return execFileSync(cmd, args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return undefined;
  }
}

// Shallow clone that replaces target; without ref, the latest default branch.
export function gitClone(repo: string, target: string, ref?: string): void {
  fs.rmSync(target, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const branch = ref ? ["--branch", ref] : [];
  execFileSync("git", ["clone", "--depth", "1", ...branch, repo, target], {
    stdio: "inherit",
  });
}
