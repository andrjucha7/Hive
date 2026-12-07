# How a hive round flows

```mermaid
flowchart TD
    H([Human]) <-->|plans the round, answers questions| Q[Queen<br/>main checkout]
    Q -->|hive spawn + brief| W1[Worker S1<br/>worktree hive/S1]
    Q -->|hive spawn + brief| W2[Worker S2<br/>worktree hive/S2]
    Q -->|hive spawn + brief| W3[Worker S3<br/>worktree hive/S3]
    W1 -->|hive ask| Q
    W1 -->|tests green: hive done| G1[Guard S1<br/>same worktree]
    G1 -->|rebase, review, preview,<br/>browser screenshots| PR1[Pull request<br/>with full report]
    PR1 -->|hive report: ~25 lines| Q
    Q -->|short report + preview URL| H
    H -->|"S1 ok"| M{Human merges<br/>on GitHub}
    H -->|"S1 bug: …"| W1
    M --> WA[Watcher]
    WA -->|merged| Q
    Q -->|hive cleanup, start what waited| W2
```

## Gates

| Gate | Enforced by | What it stops |
|---|---|---|
| Tests must pass | Stop hook on every worker and guard | A slice finishing red (after `max_red_stops` tries it may stop and the queen reports it) |
| No merge, no stray pushes | `hive hook pretool` on every Bash call | `gh pr merge`, pushes to any branch but the slice's own, repo/secret/ruleset changes, `git add -A`, force pushes |
| Secret files | `secret_paths` denied to the Read tool, `[[never]]` regexes | Any session reading or copying credentials |
| Human sign-off | The queen's report before every merge | Code that nobody tried on a preview |
| Capacity | `cap` (workers, default 3), `guard_cap` (guards, default 2), lanes, dependencies, usage floor | Too many stacks at once, two schema changes in parallel, running out of agent usage mid-slice |
