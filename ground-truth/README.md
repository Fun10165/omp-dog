# Ground-truth sources

This directory preserves the material behind [GROUND-TRUTH.md](../GROUND-TRUTH.md).
Everything here is a historical source, not an executable contract. The current
implementation contract lives in `../README.md`, `../skills/dog-acceptance-gates/SKILL.md`,
and the code under `../core`, `../omp`, `../studio`.

## Files

| File | What it is | Status |
|---|---|---|
| `USER-INPUTS.md` | Verbatim extraction of the owner's user messages from OMP sessions, 2026-08-19 15:48 → 2026-10-15 16:36 | Source; copied unchanged from the archived `dsh-dog-repo` |
| `architecture-0.9.md` | The owner-approved DoG v0.9 architecture | Approved design; the header says every item is the owner's position |
| `omp-port-plan.md` | The 2026-09-17 dsh-dog → OMP port record | Historical; §4 records five confirmed decisions, but the 2026-09-29 refactor to a plain CLI + host program superseded the plugin form |
| `CHANGELOG.md` | dsh-dog changelog through v1.3.1-alpha.1 | Historical evidence for design changes such as the v1.2.0 `dependsOn` fix |
| `graph-history.md` | DoG graph ledger from 2026-08-20 onward | Historical evidence; not a design document |

## Extraction rule for `USER-INPUTS.md`

The file's own header states the rule:

- `message.role == "user"` and `attribution == "user"`;
- system-injected `custom_message` entries (for example, todo prefaces) are excluded;
- identical text is de-duplicated by `(time, text)`.

It contains **756** entries from **8** sessions. These counts describe this Markdown file after de-duplication, not the raw row count. The sessions are:

| Session | Entries | Main topic |
|---|---:|---|
| `01a018fd` | 412 | DoG origin, v0.2/v0.9 design, DSH implementation, OMP port start |
| `01a0eb45` | 189 | OMP refactor to RPC, meta-DoG authoring, background tiers |
| `01a12f0d` | 144 | Greedy-chain work; not DoG design |
| `01a12f31` | 5 | Networking/streaming work; not DoG design |
| `01a13d84` | 2 | Exploring the dsh-dog project |
| `01a13e30` | 2 | Animation/demo request |
| `01a12eed` | 1 | Process inspection |
| `01a12f24` | 1 | Agile-development question |

The raw rows file used to build the extraction has 2,314 rows from 13 sessions.
It is a superset without the Markdown file's de-duplication, so the Markdown file
is the canonical verbatim extraction.

`USER-INPUTS.md` also contains non-DoG material (the greedy-chain work). Use
[GROUND-TRUTH.md](../GROUND-TRUTH.md) for the DoG-specific subset and for
the distinction between user ground truth, approved design, and implementation.
