# omp-dog

DoG (DAG of Goals) and DDoG (Dynamic DoG) acceptance gates for
[OMP](https://github.com/can1357/oh-my-pi).

- **DoG** freezes a deliverable, judges each goal independently, and leaves an evidence ledger.
- **DDoG** starts from one root definition, grows candidate checks from real failures, and judges
  candidates inside their parent session instead of giving each one its own model session.

当前设计、写作方法、运行契约和来源清单只有一个入口：
[`DOG-TRUTH.md`](DOG-TRUTH.md)。Agent 入口是 [`skills/dog/SKILL.md`](skills/dog/SKILL.md)。

## Install

```bash
git clone <this repo> ~/Developer/omp-dog
cd ~/Developer/omp-dog && bun install
```

`omp` must be on `PATH`, or pass `--omp <path>` / set `OMP_BIN`. The CLI runs on Bun or
Node 22.6+.

Optional short command:

```sh
ln -sfn "$PWD/cli.ts" ~/.local/bin/omp-dog
```

## Use

DoG:

```bash
./cli.ts create <graph.json> --project <project>
./cli.ts run <graphId> --project <project>
./cli.ts status <runId|graphId> --project <project>
./cli.ts host --project <project> --model <provider/model>
bun run studio <graph.json>
```

DDoG:

```bash
bun cli-ddog.ts init --project <project> --input <user-instruction.md>
bun cli-ddog.ts expand --project <project> --parent <nodeId> --input <examples.md> --source production
bun cli-ddog.ts run --project <project> --input <deliverable>
bun cli-ddog.ts status --project <project>
```

State lives in `<project>/.omp/dog/` for DoG and `<project>/.omp/ddog/` for DDoG.

`host` mode exposes `dog_validate`, `dog_create`, `dog_run`, `dog_status` to an OMP
session. Every agentic judgment is its own `omp --mode rpc` verifier session; the verdict
returns through the host tool `dog_submit_verdict`.

## Quality gates

```bash
bun run check   # oxlint + oxfmt --check + tsc --strict + vitest
bun run smoke   # end-to-end: rejection, agentic kernel, inheritance, falsification, dir/git targets
```

## Layout

```text
cli.ts                 DoG entry: create / run / status / host
cli-ddog.ts            DDoG entry: init / status / expand / run
DOG-TRUTH.md           the single current design and authoring document
ddog/                  DDoG runtime and graph model
ddog/prompts/core.md   the only DDoG node prompt source
prompts/verifier.md    the only DoG verifier prompt source
core/                  DoG engine
omp/                   OMP RPC adapter, verifier kernel, host session, report
skills/dog/SKILL.md    agent entry, points to DOG-TRUTH.md
examples/              runnable example graphs and data
references/history/    historical material; not the current contract
test/                  engine, RPC, kernel and DDoG tests
```

## License

BSD 3-Clause. See `LICENSE`.
