// Runs the API and the web dev servers side by side with prefixed output.
// Zero dependencies; stdin is detached so watch modes never block on a terminal.
import { spawn, spawnSync } from "node:child_process";

const isWin = process.platform === "win32";
const targets = [
  { name: "api", color: "\x1b[32m", args: ["run", "dev", "-w", "@mojgrad/api"] },
  { name: "web", color: "\x1b[36m", args: ["run", "dev", "-w", "@mojgrad/web"] },
];

// Preview tools announce the web port as PORT. The API would take it (the shell's value wins over
// --env-file), so both servers would claim 5173: the API port comes from .env, the web port from MG_WEB_PORT.
const childEnv = { ...process.env };
delete childEnv.PORT;

let stopping = false;
const children = targets.map(({ name, color, args }) => {
  const child = spawn("npm", args, { shell: isWin, stdio: ["ignore", "pipe", "pipe"], env: childEnv });
  const prefix = `${color}[${name}]\x1b[0m `;
  for (const [stream, out] of [
    [child.stdout, process.stdout],
    [child.stderr, process.stderr],
  ]) {
    let buffer = "";
    stream.setEncoding("utf8");
    stream.on("data", (chunk) => {
      buffer += chunk;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) out.write(`${prefix}${line}\n`);
    });
  }
  child.on("exit", (code) => {
    if (!stopping) {
      process.stdout.write(`${prefix}exited with code ${code}, stopping the others\n`);
      shutdown(code ?? 1);
    }
  });
  return child;
});

function killTree(child) {
  if (child.exitCode !== null || !child.pid) return;
  if (isWin) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else child.kill("SIGTERM");
}

function shutdown(code) {
  if (stopping) return;
  stopping = true;
  children.forEach(killTree);
  setTimeout(() => process.exit(code), 300);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
