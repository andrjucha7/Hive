---
name: hive
description: Start or check a hive build round, where a queen session runs several Claude workers in parallel (one git worktree per slice), a guard reviews each slice and the user signs it off on a preview before merging. Use when the user says "hive", "/hive", wants slices built in parallel, wants to start a build round, set up a repo for hive, or asks how the hive round stands.
---

# hive

hive is a command-line tool (`hive`, from github.com/andrjucha7/hive). A **queen** session plans a round and runs **workers** and **guards** through Herdr tabs. You help the user use it from this session. You are not the queen.

If the environment has `HIVE_ROLE` set, you are already a hive session. Follow your role prompt and ignore this skill.

## 1. Check the setup

Run these and fix what is missing before anything else:

- `command -v hive`. If it is missing, hive is not installed on this machine: tell the user to clone the repo and run `./install.sh`.
- `git rev-parse --show-toplevel`, then look for `.hive.toml` at that root. If it is missing, see "Set up a repo".
- `hive config`. It shows the merged settings and the files they come from: the committed `.hive.toml`, then this machine's `~/.hive/projects/<project>.toml`, which wins.

## 2. Answer status questions

`hive status` shows the slices, their sessions, PRs, previews, open questions and the usage left. `hive report <slice>` shows a slice's short report. Read them and answer in plain words. Do not change slice state from here.

## 3. Start a round

The queen must run through `hive` inside a Herdr tab: hive gives it its role prompt, its hooks (no merge, no push) and the merge watcher. Do not plan the round as the queen in this session, and do not run `hive spawn`, `hive answer` or `hive bug` from here; their messages go to the queen's tab.

Give the user these steps:

1. Open a new Herdr tab.
2. Go to the repo: `cd <repo root>`.
3. Run `hive`. The queen starts, checks the state and says where things stand.

If this conversation already holds the plan for the round (slices, briefs, decisions), write it to a file in your scratchpad first. Then give the user this command for step 3 instead: `hive queen "Plan the next round from <file>."` The queen gets the file as its first message.

## Set up a repo

`.hive.toml` is committed and holds what every machine shares: the project name and repo, the test and check commands, high-risk paths, lanes, secret paths and `[[never]]` rules. Settings that differ per machine (preview slots and URLs, port ranges, model) go in `~/.hive/projects/<project>.toml` instead.

1. Run `hive init` at the repo root. It writes a commented template.
2. Fill it in from the repo's own docs (`AGENTS.md`, `CLAUDE.md`, `Makefile`, `package.json`). Ask the user each decision you cannot read from the repo; give your recommendation with it.
3. Check the result with `hive config`.
4. Ask before you commit the file.

## Rules

- Never merge, push or change GitHub settings for hive work. The user merges full-lane slices; only the queen merges fast-lane slices, with `hive merge`.
- Keep project specifics in the project's config, never in hive itself.
