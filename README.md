# omp-dog

DoG (DAG of Goals) acceptance gates for [OMP](https://github.com/can1357/oh-my-pi): turn
"is this deliverable actually good?" into per-goal judgment, each judged by its own
independent verifier, and leave an evidence ledger behind.

Ported from [dsh-dog](https://github.com/Fun10165/dsh-dog) (the DSH/Cordis deployment of
the same engine). **This deployment is not an OMP extension.** It is a plain program that
drives OMP over its RPC protocol: `omp-dog host` serves the DoG tools to a real session
through `set_host_tools`, and every agentic judgment is its own `omp --mode rpc` verifier
session whose verdict comes back as a host-tool call.

## What it is / is not

- **Is**: a graph of goals; a compile step that freezes every verifier target into
  immutable bytes; exactly two judgment kernels (a script, or a natural-language
  goal judged by a session); a content-addressed store; an append-only evidence
  ledger; incremental reuse of a prior verdict when neither the object nor the judgment
  changed.
- **Is not**: a work executor (DoG judges artifacts; producing them is the caller's job),
  a rules engine (a branch that is *entirely* mechanical belongs in ordinary tests), or a
  plugin (it registers nothing with OMP at load time and needs no session restart to
  change).

## Install

```bash
git clone <this repo> ~/Developer/omp-dog
cd ~/Developer/omp-dog && bun install
```

Nothing else is installed into OMP: no extension entry, no `~/.omp/agent/extensions` link.
The CLI runs on Bun or Node 22.6+ (`node cli.ts …` strips types natively). `omp` must be
on `PATH` (or pass `--omp <path>` / set `OMP_BIN`).

To get a short command, link the entry onto `PATH` — the script resolves its own resources
relative to the real file, so a symlink works from any working directory:

```sh
ln -sfn "$PWD/cli.ts" ~/.local/bin/omp-dog     # then: omp-dog run <graphId> --project .
```

## Use

```bash
# Compile a graph and freeze its targets; prints { graphId, graphDigest, acceptancePlans }
./cli.ts create graphs/article-quality.json --project .

# Judge the latest revision; prints the run report. Exit 0 on success/partial_success.
./cli.ts run article-quality --project .

# Read one run record (by run ID, or the latest terminal run of a graph ID)
./cli.ts status article-quality --project .

# Start an OMP session whose DoG tools this process serves over RPC
./cli.ts host --project . --model <provider/model> [-- <extra omp flags>]

# Edit a graph visually: a Drawflow canvas over one graph file, saved through the validator
bun run studio examples/do-dog-genesis.graph.json
```

Options: `--project <dir>`, `--omp <path>`, `--model <m>`, `--thinking <level>`,
`--concurrency <n>` (concurrent verifier sessions, default 4), `--timeout <seconds>`
(verdict budget per verifier, default 900). State lives in **`<project>/.omp/dog/`** —
graphs, runs, captures and verifier sessions travel with the repository they describe.

In `host` mode the session sees four extra tools:

| Tool | Contract |
|---|---|
| `dog_validate` | static graph validation; writes nothing |
| `dog_create` | compile + freeze every target; returns the `graphId` |
| `dog_run` | judge the latest revision and return the run report (streams per-goal progress as tool updates) |
| `dog_status` | read one run record |

## How a judgment happens

Two kernels, and only two:

| Kernel | Judged by | Contract |
|---|---|---|
| `programmatic` | a script from `scripts/`, run with the frozen object's path as its only argument | stdout `{"verdict":"pass\|fail\|inconclusive","evidence":…}`; a missing script, an execution failure, a non-zero exit, or unparsable/invalid output is `inconclusive` |
| `agentic` | one `omp --mode rpc` verifier session, spawned per goal | the session reads the frozen object and calls the host tool `dog_submit_verdict` once; that call *is* the verdict |

A verifier session is started with a frozen plan, because OMP fixes the tool face and the
system prompt at launch:

```bash
omp --mode rpc --no-ui --no-extensions --no-skills --no-rules \
    --tools read,grep,glob --cwd <frozen object dir> \
    --session-dir <evidence dir> --append-system-prompt "<prompts/verifier.md>"
```

The engine places the captured object in that working directory (a directory capture is
cloned there as a tree) and the brief names the object, its byte size, and its sha256 — so
a verifier judges the *frozen* bytes, never the live tree. A session that never submits a
verdict, or that exceeds its budget, settles `inconclusive` and the goal becomes
`needs_human`: a missing verdict can never pass a gate.

**Freezing is clone-based.** A file target is hashed by streaming, then placed with the
first mechanism that actually clones: Node's `COPYFILE_FICLONE_FORCE`, then the platform's
own clone (`cp -c` on macOS, `cp --reflink=always` on Linux), then a byte copy. Two
mechanisms because neither covers every runtime — measured here on APFS with 300 MiB: Bun
clones through every path, while Node 26 answers `ENOSYS` to the force flag and silently
byte-copies for the plain clone flag, so `cp -c` is what keeps Node cloning. A clone costs
under 2 ms and no extra space; a byte copy costs 120–300 ms and the full size. The copy
lands under a temporary name and is renamed into place, because `clonefile` refuses an
existing destination and the rename keeps replacement atomic. `OMP_DOG_NO_COW=1` skips both
clone attempts. Before materializing, the stored bytes are re-hashed against what was
recorded, so a corrupted store is refused rather than judged.

**A git target is a commit, not a checkout.** `{"kind": "git", "ref": "HEAD"}` resolves the ref
to a commit, materializes that tree with `git archive` (which never writes into the repository),
hashes it like any tree, and records the ref, the resolved commit, and the subtree in the object's
provenance — the brief tells the verifier which commit it is looking at. Uncommitted work in the
live tree is not part of the object, so editing files does not move the anchor until you commit.
The identity is `git:<commit>` (or `git:<commit>:<path>` for a subtree): precise and free, where a
tree digest costs a full hash pass.

**A directory target is a tree, not an archive.** Every regular file is hashed, and the
tree is frozen by cloning it (`cp -cR` on APFS, `cp -a --reflink=always` on Linux, plain
recursive copy otherwise); the verifier's working directory receives that clone, and a
directory capture is handed to both kernels as the directory itself. The object's identity
is `tree:` plus the digest of the sorted manifest (relative path, size, content hash) — so
touching a file's mtime no longer moves the anchor the way a `.tar` header did. Captures
written by earlier revisions as `.tar` are still readable: the engine detects the legacy
form and unpacks it.

**Provenance.** Every agentic verdict records the verifier session's transcript path, so
"who judged this, and on what evidence" is answerable after the fact. The verdict itself is
the session's own; the engine binds it to the bytes and the goal it was issued for.

## The graph (schemaVersion `0.9`)

```jsonc
{
  "schemaVersion": "0.9",
  "id": "article-quality",
  "root": "root",
  "nodes": {
    "root": { "kind": "composite", "title": "…", "constraint": "hard", "target": "article.md",
              "completion": { "op": "all", "items": [{ "op": "ref", "id": "no-slop" }] },
              "verifier": { "mode": "agentic", "goal": "overall assertion…" } },
    "no-slop": { "kind": "leaf", "title": "…", "constraint": "hard", "target": "article.md",
                 "verifier": { "mode": "agentic", "goal": "check for AI slop…" } }
  },
  "contains": [{ "parent": "root", "child": "no-slop", "required": true, "failure": "fatal" }],
  "dependsOn": []
}
```

- `leaf` = one verifier; `composite` = a `completion` expression over its children
  (`ref` / `all` / `any` / `not` / `atLeast`) plus an optional, recommended
  **whole-object assertion** that runs after the subtree settles and can only *demote* the result.
- `contains` carries `required`, `failure` (`fatal` / `tolerable` / `degrade`) and
  `degradeTo`; failures propagate upward until a relation tolerates them.
- `dependsOn` reads "{source} waits for {target}": a scheduling gate, nothing more.
- `target` names what is judged: a workspace-relative path (a file, or a directory frozen as a
  cloned tree), or `{"kind": "git", "ref": "HEAD"}` for a committed tree, with an optional
  `"path": "src/lib"` for one subtree of it. A ref that does not resolve is captured as
  `exists: false` with a `missing:` digest prefix (so a graph can gate on a commit that does not
  exist yet); the goal then settles by its verifier, often `needs_human` or `failure`. A workspace
  that is not a repository at all is a configuration error and throws.
- `background` (optional) names workspace-relative markdown files handed to **every** agentic
  verifier before its goal, in two tiers: `general` — what this system is and how to read
  what is being judged (stable; it changes when the product changes) — and `specific` — only what
  this trigger needs, such as the user's original words and what this submission is meant to solve.
  Judgments like "is any essential aspect missing" or "is this branch unrelated to the goal" are
  unanswerable without the specific tier. Both files are read and frozen at `create`, both digests
  fold into every agentic judgment identity (editing either re-judges the graph), and naming a file
  that cannot be read is an error rather than a silent omission.
- The root is `composite` with `constraint: "hard"`; both are enforced by `create`.
- `$schema` (optional) is editor metadata: a graph file may name a JSON Schema for tooling, and
  the parser ignores it rather than folding it into the compiled graph.

The full language and operational rules ship as a skill:
[`skills/dog-acceptance-gates/SKILL.md`](skills/dog-acceptance-gates/SKILL.md). OMP does not
discover skills inside arbitrary repositories; install it where the session can see it (a
managed skill, `~/.omp/agent/skills/<name>/SKILL.md`, or `.omp/skills/<name>/SKILL.md` in
the project).

## Authoring a graph by hand

`bun run studio <graph-file>` serves a [Drawflow](https://github.com/jerosoler/Drawflow) canvas
for one graph on `127.0.0.1`, opens it in a browser, and writes the file back on save:

- a **node** is a goal: id, title, and a one-line preview of the judgment sit on the canvas,
  every other field in the inspector panel on the right;
- a **blue solid wire** is containment (`parent -> child`), drawn from the upper port;
- an **orange dashed wire** is a dependency (`source -> target`), drawn from the lower port.

Two properties come from the canvas instead of from hand-editing:

- A composite's `completion` is **derived** as `all(ref …)` over its children, so the expression
  cannot drift out of sync with the containment edges. Canvas order only determines the order the
  refs are written; `all` itself is order-independent. Fill the `completion` field to override that
  for `any` / `not` / `atLeast` shapes.
- Saving runs **the same validator the engine uses** (`create` / `dog_validate`). A graph it
  rejects is reported in the page and **nothing is written**; the canvas's own structural rules
  (exactly one root, one parent per node, a composite with children, a leaf with a judgment) are
  checked before that.

Every save leaves `<graph>.bak.<local clock>` behind (the newest five are kept), and node
positions live in `<graph>.layout.json` (both patterns are in `.gitignore`). The first save
normalizes the file's formatting to tab-indented JSON and keeps the author's node order, so
later diffs stay small.

The page has no build step: `studio/server.ts` bundles `studio/app.ts` with Bun's bundler on
request. Everything the canvas *means* lives in `studio/dogflow.ts` — pure functions, covered by
`test/studio.spec.ts`; the server's write invariants by `test/studio-server.spec.ts`.

## Inheritance

The inheritance anchor is `sha256({object digest, judgment identity})`, where the object
digest is `sha256:<content hash>` for a file, `tree:<manifest digest>` for a tree, and
`git:<commit>[:<path>]` for a committed tree, and the judgment identity is the script's
content hash, or the sha256 of the goal text *together with the graph's background
digest* (a graph with no background hashes exactly as it did before that field existed).
When the anchor matches the graph's most recent terminal run and that run has a verification
record for the goal, the goal settles `inherited` and no verifier runs. Change the object,
the goal, or the background and it re-runs. A fresh or fully re-verified submission is
normal; reuse is what makes iteration cheap.

The prefixes never collide, which is what makes each scheme change a deliberate migration: records
written while directory targets were `.tar` archives do not match the tree anchors, and a `.tar`
anchor never matches a `git:` one, so the first run after a switch re-judges the affected goals
once. File-target goals are unaffected and keep inheriting.

## Limits (read before trusting a green root)

- **Agentic judgments are single-shot**: one isolated verifier session per goal, no
  re-check, no voting.
- **Inheritance anchors, it does not re-verify**: an unchanged agentic leaf reuses its
  prior verdict, so drift in model behavior stays invisible until the anchor changes.
- **A verdict is written by a model-driven session.** The engine binds it to the frozen
  bytes and the goal, which rules out stale or mismatched reuse — it is not
  cryptographic proof of independence.
- Anything that must be reproducible belongs in a programmatic script; anything
  judgment-based is best read as evidence, with human confirmation for high-stakes goals.

## Quality gates

```bash
bun run check   # oxlint + oxfmt --check + tsc --strict + vitest
bun run smoke   # end-to-end against a throwaway project (four model turns)
```

`smoke` runs the all-programmatic rejection, the agentic kernel through a real verifier
session, inheritance on re-run, a falsification case that must fail the root, a directory
target, and a git target. It asserts on the engine's own persisted report, never on the
model's prose.

## Layout

```
cli.ts              entry: create / run / status / host
GROUND-TRUTH.md     user ground truth and the approved design, with sources
ground-truth/       verbatim source archive (user inputs, v0.9 architecture, port record)
studio/             the visual graph editor (Drawflow canvas + a local server)
omp/                OMP-facing adapter: rpc client, verifier kernel, host session, report
core/               engine: graph parsing, capture, scheduling, composition, inheritance
prompts/verifier.md the persona appended to every verifier session
scripts/            the programmatic script library (CommonJS by contract)
skills/             the product manual for an agent (install separately)
examples/           ready-to-run demo graphs
test/               engine, RPC and kernel tests (vitest), plus a fake RPC server
dev/smoke.sh        the end-to-end gate
```

## Caveats

- The engine shells out to `cp` for tree clones (with a plain recursive copy as the fallback)
  and to `tar` only to read captures stored by earlier revisions as archives.
- Cloning is an optimization with a real fallback, not a requirement: every path behaves identically
  when the filesystem cannot clone. Set `OMP_DOG_NO_COW=1` where cloning is unreliable.
- The script library is **CommonJS** while the repository is ESM, so `scripts/` carries its
  own `package.json` pinning `"type": "commonjs"`.
- Two concurrent `run`s of the same graph race on supersede bookkeeping; run one graph at a
  time.
- `--tools` on the verifier sessions is a tool *selection*, not a whitelist, which is why
  the sessions are also started with `--no-extensions --no-skills --no-rules`.
- Tools write only under `<project>/.omp/dog/` and never touch unrelated files.

## License

BSD 3-Clause (see `LICENSE`), same as the upstream engine.
