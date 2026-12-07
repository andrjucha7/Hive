# hive

Parallel Claude Code sessions with a human in charge. A queen session plans with you, up to three workers build slices in parallel (test-first, each in its own git worktree), and a fresh guard session reviews each one, checks it on a live preview with browser screenshots and opens its PR. You always merge. Runs on Herdr, so every session is a tab you can watch on the Mac or on iOS.

I use it to build my own projects. So far it has delivered 18 merged pull requests: 9 in [TokenVoice](https://github.com/andrjucha7/tokenvoice) (including its open-source export), 8 in the training pipeline of [swiss-german-speech](https://github.com/andrjucha7/swiss-german-speech) and 1 in Switela.

**Demo:** TODO(Andrej): terminal recording of one round, see [media/](media/).

**How it flows:** [docs/flow.md](docs/flow.md) (diagram and the gates) · **A real round:** [docs/case-study.md](docs/case-study.md)

## Why it is built this way

- **The human merges, always.** Agents write code and open PRs; a PreToolUse hook blocks merges, stray pushes and repo changes, so this holds even when a prompt is ignored.
- **Tests are a hard gate.** A worker cannot finish while the project's test command is red.
- **A fresh session reviews.** The guard did not write the code, so it reviews it like a stranger, then proves the "Try it" steps on a preview.
- **Short reports.** Everything the human reads follows one writing standard (`prompts/writing.md`), so a 25-line report is enough to decide.
- **No app knowledge in hive.** Previews, tests and ports come from the project's own commands in `.hive.toml`.

## Roles

| Role | Where | Does | Never |
|---|---|---|---|
| **queen** | the Herdr tab you run `hive` in, main checkout | plans the round with you, writes briefs, spawns workers and guards, relays questions, gives you the short report before every merge, sends your bugs back | edits project code (unless you tell it to), pushes, merges |
| **worker** | own tab, own worktree `~/.hive/worktrees/<project>/<slice>`, branch `hive/<slice>` | builds the slice test-first, marks it done in the build plan, writes the summary with the "Try it" steps, `hive done --summary` | pushes, opens PRs, merges |
| **guard** | replaces the worker in the same worktree | rebases, runs `/rev`, starts the preview, follows "Try it" in a browser and takes screenshots, pushes the branch, opens the PR, `hive done --summary --report --pr` | merges, pushes any other branch |
| **watch** | own tab | polls GitHub; tells the queen when a slice's PR is merged or closed; stops previews at merge, close or after `idle_hours` | — |

## The flow

1. `hive` in a Herdr tab, inside the project's main checkout. The queen recovers state and tells you where things stand.
   To pick up an earlier queen conversation, run `hive -r`, not plain `claude -r`: only `hive` tells the workers where the queen is and loads the queen's safety hook. A queen resumed the plain way runs `hive queen --here`; until then hive keeps its messages in `hive inbox` and `hive status` shows the queen as GONE.
2. You and the queen pick slices. The queen runs `hive spawn <slice> --task-file <brief> [--after S1] [--lane contracts]`. Spawns queue (exit 75) when the cap, a lane, a dependency or the usage floor says not yet.
3. A worker with a question runs `hive ask`; the queen relays it to you; your answer goes back with `hive answer`. The worker keeps going on everything the answer does not block.
4. A worker cannot finish while the test command is red (Stop hook). After `max_red_stops` red tries it may stop and the queen tells you.
5. Worker done → the queen spawns the guard → the guard checks the "Try it" steps on the slice's preview, puts the screenshots on the `hive-screens` branch and opens the PR → the queen runs `hive report <slice>` and gives you the short report (about 25 lines): the preview URL, **What you can do now**, **Try it**, **What you can't click**, **Review in short**. The full report with screenshots is the PR description.
6. You test on the preview and reply in the queen's tab: `<slice> ok`, or `<slice> bug: <what you saw>`. A bug goes back to a worker (`hive bug`), the guard checks the fix on the preview, updates the PR and you get a new report.
7. After ok, you merge on GitHub. The watcher (or you: "merged S3") tells the queen, which runs `hive cleanup` and starts what waited for it, from fresh main. After each round the queen gives you a summary of about 15 lines.

Everything the founder reads follows `prompts/writing.md` (short imperative sentences, based on ASD-STE100). hive appends it to every role's prompt.

## Previews

One preview per open PR, on a fixed slot from `[[preview.slots]]` (name, URL, port), so the URLs stay stable for the login setup and the proxy. `hive preview start` takes the slice's own slot or a free one; with all slots busy it exits 75. hive stops a preview at merge, close, cleanup, or after `idle_hours` without a restart; the queen can start it again. The project's `[preview] start` and `stop` commands do the real work, so hive knows nothing about the app.

Notifications: Herdr shows when a tab needs you (a question, a finished turn), including in the Herdr iOS app.

## Settings on each machine

`.hive.toml` is committed, so every machine shares it. Settings that differ per machine go in `~/.hive/projects/<project>.toml` (same format, any section). That file wins over `.hive.toml`. Typical contents: `[preview]` slots and URLs, `[ports]` ranges, `[project] model` or `cap`. `hive config` prints the merged settings and the files they come from. `HIVE_HOME` moves `~/.hive`.

## Guard rails

`hive hook pretool` (a PreToolUse hook on Bash in every hive session) blocks: `gh pr merge`, repo/secret/variable/ruleset/release changes, `gh api` writes, any `git push` except the slice's own branch (`--force-with-lease` allowed, `--force`, deletes, `--all`, `--tags` not; the queen may not push at all), bare `git stash`, `pkill`/`killall`, `--no-sandbox`, `git add -A`/`.`, `git commit -a`, prettier, `git merge`, plus the project's `[[never]]` regexes. `secret_paths` are denied to the Read tool.

The hooks live in each worktree's `.claude/settings.local.json`, which hive writes and excludes from git.

## Commands

    hive                       start the queen (inside a Herdr tab)
    hive -r                    start the queen and resume an earlier queen conversation (= hive queen -r)
    hive queen --here          a queen resumed with plain `claude -r`: send hive's messages to this tab
    hive inbox                 queen: messages missed while her tab was gone
    hive init                  write a .hive.toml template into this repo
    hive status [--json]       slices, sessions, PRs, open questions, usage left
    hive spawn <slice> ...     start a worker (or --role guard)
    hive set <slice> k=v ...   plan or correct a slice's state
    hive ask "<question>"      worker/guard → founder, through the queen
    hive answer <slice> "<a>"  queen → the slice's session
    hive done --summary F      worker finished (or --red: gave up)
    hive done --summary F --report F --pr N   guard: short report, full PR body
    hive report <slice>        the short report for the founder
    hive preview start [<s>] | stop <s> | list
    hive screens <png> ...     guard: screenshots to the screens branch, prints Markdown links
    hive bug <slice> "<text>"  queen: the founder found a bug; back to a worker
    hive watch [--interval S]  merge watcher (the queen starts it)
    hive cleanup <slice>       after merge: stop its stack, remove worktree and branch
    hive quota                 Claude usage left
    hive config                the merged settings and their files

## Setup

    ./install.sh               # links bin/hive into ~/.local/bin and skill/ into ~/.claude/skills/hive
    cd <project> && hive init  # or copy examples/config.example.toml to .hive.toml

The `hive` skill makes hive known to every Claude Code session on the machine: `/hive` checks the setup, sets up a repo, answers status questions and tells you how to start the queen. Run `./install.sh` on each machine.

Needs Python 3.11+ (or `tomli`), `git`, `gh` (logged in), `claude`, Herdr's `hc`, and optionally `quota-axi`.

Machine settings: `~/.hive/projects/<project>.toml` (optional, see above).

State: `~/.hive/state/<project>/` (`queen.json`, `events.log`, `slices/<slice>/{state.json,brief.md,question.md,answers.md,summary.md,report.md,bugs.md,test.log}`).

Sessions start with `claude --permission-mode auto --append-system-prompt-file <state>/prompts/<role>.md` (the role's prompt plus `prompts/writing.md`), which keeps Claude Code's own system prompt and adds the role on top.

## Tests

    python3 -m unittest discover -s tests -v

38 tests. Each gets a throwaway git repo with a bare origin and its own `HIVE_HOME`.

## Stack

Python 3.11 (standard library only, one file: `bin/hive`), git worktrees, GitHub CLI, Claude Code hooks, Herdr.

## License

No license: the code is shown for reference. All rights reserved.
