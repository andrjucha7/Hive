// hive's guard rails for a worker or guard that runs in Pi instead of Claude Code.
// hive spawn loads it with `pi --extension`. It calls the same hooks Claude Code calls,
// with the same JSON on stdin and the same exit codes, so the rules live in one place:
//   tool_call (bash, read)  -> `hive hook pretool`  exit 2 = blocked, stderr = why
//   agent_before_settle     -> `hive hook stop`     exit 2 = tests red, stderr = what to fix
import { spawn } from "node:child_process";
import { isToolCallEventType, type ExtensionAPI } from "@earendil-works/pi-coding-agent";

const HIVE = process.env.HIVE_BIN || "hive";

function hook(sub: "pretool" | "stop", input: object, timeoutMs: number): Promise<{ code: number; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(HIVE, ["hook", sub], { stdio: ["pipe", "ignore", "pipe"] });
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGTERM"), timeoutMs);
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (e) => {
      clearTimeout(timer);
      // hive missing: fail closed for commands, open for the stop gate (nothing to run it with)
      resolve({ code: sub === "pretool" ? 2 : 0, stderr: `hive hook ${sub} could not run: ${e.message}` });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 2, stderr: stderr.trim() });
    });
    child.stdin.end(JSON.stringify(input));
  });
}

export default function (pi: ExtensionAPI) {
  pi.on("tool_call", async (event, ctx) => {
    let input: object | undefined;
    if (isToolCallEventType("bash", event)) {
      input = { tool_name: "Bash", tool_input: { command: event.input.command }, cwd: ctx.cwd };
    } else if (isToolCallEventType("read", event)) {
      input = { tool_name: "Read", tool_input: { file_path: event.input.path }, cwd: ctx.cwd };
    }
    if (!input) return;
    const r = await hook("pretool", input, 10_000);
    if (r.code === 2) return { block: true, reason: r.stderr || "hive blocked this command" };
  });

  // The test gate. `hive hook stop` caps itself (gate.max_red_stops), so this cannot loop forever.
  const timeoutMs = (Number(process.env.HIVE_TEST_TIMEOUT) || 3600) * 1000 + 120_000;
  pi.on("agent_before_settle", async (event, ctx) => {
    const r = await hook("stop", { cwd: ctx.cwd }, timeoutMs);
    if (r.code !== 2) return;
    return {
      entries: [...event.entries, {
        type: "custom_message",
        customType: "hive-test-gate",
        content: r.stderr || "hive: the tests are red; you cannot finish yet.",
        display: true,
      }],
      continue: true,
    };
  });
}
