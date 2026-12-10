# hive

Parallel coding agent sessions with a human in charge. A queen session plans with you, worker sessions build slices in parallel (test-first, each in its own git worktree), and a fresh guard session reviews each one, checks it on a live preview with browser screenshots and opens its PR.

How many run at once is a setting: `cap` limits workers (default 3) and `guard_cap` limits guards (default 2). Set them in `.hive.toml`, or per machine (see [Settings on each machine](#settings-on-each-machine)). A spawn over the cap waits in the queue until a session finishes.

How a round flows, with the gates that hold it together: [docs/flow.md](docs/flow.md).

## Roles

| Role | Where | Does | Never |
|---|---|---|---|
| **queen** | the terminal tab you run `hive` in, main checkout | plans the round with you, writes briefs, spawns workers and guards, relays questions, gives you the short report before every merge, sends your bugs back | edits project code (unless you tell it to), pushes, merges |
| **worker** | own tab, own worktree `~/.hive/worktrees/<project>/<slice>`, branch `hive/<slice>` | builds the slice test-first, marks it done in the build plan, writes the summary with the "Try it" steps, `hive done --summary` | pushes, opens PRs, merges |
| **guard** | replaces the worker in the same worktree | rebases, reviews, starts the preview, follows "Try it" in a browser and takes screenshots, pushes the branch, opens the PR, `hive done --summary --report --pr` | merges, pushes any other branch |
| **watch** | own tab | polls GitHub; tells the queen when a slice's PR is merged or closed; stops previews at merge, close or after `idle_hours` | — |

## The flow

1. Run `hive` inside the project's main checkout. The queen recovers state and tells you where things stand.
   To pick up an earlier queen conversation, run `hive -r`: only `hive` tells the workers where the queen is and loads the queen's safety hook. A queen resumed outside hive runs `hive queen --here`; until then hive keeps its messages in `hive inbox` and `hive status` shows the queen as GONE.
2. You and the queen pick slices. The queen runs `hive spawn <slice> --task-file <brief> [--after S1] [--lane contracts]`. Spawns queue (exit 75) when the cap, a lane, a dependency or the usage floor says not yet.
3. A worker with a question runs `hive ask`; the queen relays it to you; your answer goes back with `hive answer`. The worker keeps going on everything the answer does not block.
4. A worker cannot finish while the test command is red (stop hook). After `max_red_stops` red tries it may stop and the queen tells you.
5. Worker done → the queen spawns the guard → the guard checks the "Try it" steps on the slice's preview, puts the screenshots on the `hive-screens` branch and opens the PR → the queen runs `hive report <slice>` and gives you the short report (about 25 lines): the preview URL, **What you can do now**, **Try it**, **What you can't click**, **Review in short**. The full report with screenshots is the PR description.
6. You test on the preview and reply in the queen's tab: `<slice> ok`, or `<slice> bug: <what you saw>`. A bug goes back to a worker (`hive bug`), the guard checks the fix on the preview, updates the PR and you get a new report.
7. After ok, you merge on GitHub. The watcher (or you: "merged S3") tells the queen, which runs `hive cleanup` and starts what waited for it, from fresh main. After each round the queen gives you a summary of about 15 lines.

Everything you read follows `prompts/writing.md` (short imperative sentences, based on ASD-STE100). hive appends it to every role's prompt.

## Previews

One preview per open PR, on a fixed slot from `[[preview.slots]]` (name, URL, port), so the URLs stay stable for the login setup and the proxy. `hive preview start` takes the slice's own slot or a free one; with all slots busy it exits 75. hive stops a preview at merge, close, cleanup, or after `idle_hours` without a restart; the queen can start it again. The project's `[preview] start` and `stop` commands do the real work, so hive knows nothing about the app.

## Settings on each machine

`.hive.toml` is committed, so every machine shares it. Settings that differ per machine go in `~/.hive/projects/<project>.toml` (same format, any section). That file wins over `.hive.toml`. Typical contents: `[preview]` slots and URLs, `[ports]` ranges, `[project] model` or `cap`. `hive config` prints the merged settings and the files they come from. `HIVE_HOME` moves `~/.hive`.

## Guard rails

`hive hook pretool` (a pre-tool hook on shell commands in every hive session) blocks: `gh pr merge`, repo/secret/variable/ruleset/release changes, `gh api` writes, any `git push` except the slice's own branch (`--force-with-lease` allowed, `--force`, deletes, `--all`, `--tags` not; the queen may not push at all), bare `git stash`, `pkill`/`killall`, `--no-sandbox`, `git add -A`/`.`, `git commit -a`, prettier, `git merge`, plus the project's `[[never]]` regexes. `secret_paths` are denied to the agent's file-read tool.

hive writes the hooks into each worktree's local agent settings and excludes them from git.

## Another agent for a role

Workers and guards run in Claude Code unless `[agents.<role>]` says otherwise. They can also run in [Pi](https://github.com/earendil-works/pi), for example so that a different model reviews the workers' code. Put this in `~/.hive/projects/<project>.toml` on that machine:

```toml
[agents.guard]
cmd = "pi"                        # claude (default) or pi
model = "<provider>/<model>"      # required for pi
skills = ["~/.claude/skills"]     # default; passed to pi as --skill, so /skill:rev works
effort = "high"                   # optional: claude --effort, or the model's :<level> in pi
```

- The queen always runs in Claude Code.
- `effort` also works without `cmd`, to set a Claude role's effort. The older `[effort]` section (`worker = "medium"`, `guard = "high"`) still works; `agents.<role>.effort` wins.
- A Pi session gets the role's prompt (`--append-system-prompt`) and `pi/hive-guard.ts` (`--extension`). The extension sends Pi's bash and read calls to `hive hook pretool` and runs `hive hook stop` before Pi settles, so the command rules, `secret_paths` and the test gate are the same as in Claude Code.
- Before it spawns, hive runs `pi auth check --model <model>`. When Pi is not ready (for example, an expired sign-in), the session runs in Claude Code and the queen is told why.
- The Claude usage floor (`[quota]`) does not hold a session that runs in Pi.
- Pi has no permission prompts: the hive rules above are the only limits on its commands.

## Commands

    hive                       start the queen
    hive -r                    start the queen and resume an earlier queen conversation (= hive queen -r)
    hive queen --here          a queen resumed outside hive: send hive's messages to this tab
    hive inbox                 queen: messages missed while her tab was gone
    hive init                  write a .hive.toml template into this repo
    hive status [--json]       slices, sessions, PRs, open questions, usage left
    hive spawn <slice> ...     start a worker (or --role guard)
    hive set <slice> k=v ...   plan or correct a slice's state
    hive ask "<question>"      worker/guard → you, through the queen
    hive answer <slice> "<a>"  queen → the slice's session
    hive done --summary F      worker finished (or --red: gave up)
    hive done --summary F --report F --pr N   guard: short report, full PR body
    hive report <slice>        the short report for you
    hive preview start [<s>] | stop <s> | list
    hive screens <png> ...     guard: screenshots to the screens branch, prints Markdown links
    hive bug <slice> "<text>"  queen: you found a bug; back to a worker
    hive watch [--interval S]  merge watcher (the queen starts it)
    hive cleanup <slice>       after merge: stop its stack, remove worktree and branch
    hive quota                 agent usage left
    hive config                the merged settings and their files

## Setup

    ./install.sh               # puts bin/hive on PATH and installs the hive skill for the agent
    cd <project> && hive init  # or copy examples/config.example.toml to .hive.toml

The `hive` skill makes hive known to every agent session on the machine: `/hive` checks the setup, sets up a repo, answers status questions and tells you how to start the queen. Run `./install.sh` on each machine.

Machine settings: `~/.hive/projects/<project>.toml` (optional, see above).

State: `~/.hive/state/<project>/` (`queen.json`, `events.log`, `slices/<slice>/{state.json,brief.md,question.md,answers.md,summary.md,report.md,bugs.md,test.log}`).

Each session starts with the role's prompt (`prompts/<role>.md` plus `prompts/writing.md`) appended to the agent's own system prompt.

## Requirements

Python 3.11+ (or `tomli`), `git` and `gh` (logged in).

The roles, worktrees, gates and reports don't depend on a particular agent. The current runtime drives **Claude Code** sessions (its CLI and its hooks; workers and guards can also run in **Pi**, see [Another agent for a role](#another-agent-for-a-role)) in tabs of the **Herdr** terminal (its `hc` command), and optionally reads usage from `quota-axi`. Running hive with another coding agent or terminal means replacing those two adapters in `bin/hive`.

## Tests

    python3 -m unittest discover -s tests -v

Each test gets a throwaway git repo with a bare origin and its own `HIVE_HOME`.
