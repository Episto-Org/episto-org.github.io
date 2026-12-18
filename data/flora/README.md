# FLoRA snapshot

Replication records from FLoRA, the FORRT Library of Reproduction and Replication Attempts (CC BY 4.0), by FORRT: <https://forrt.org/>,
DOI [10.5281/zenodo.24461022](https://doi.org/10.5281/zenodo.24461022). Licensed CC BY 4.0: credit
FORRT's FLoRA when you use these files. They are not part of Episto's CC0 data.

- Source: a local copy of flora.csv
- Taken: 2026-12-18
- SHA-256 of flora.csv: `b9f7f874e4089f31fe48c43f2aaed025b298e89a8a26ff3408482187e043646c`
- 3101 records -> 2766 papers, 3058 links; skipped: 12 (replication dated before the original), 31 (no DOI or OpenAlex ID for the original)

Built by `node tools/flora.mjs` (tools/lib/flora.mjs). These are records and
candidates, never flags: a member proposes a flag and a lottery panel decides.

| Tier | Papers |
|---|---:|
| `repeated_failure` | 34 |
| `failed` | 906 |
| `contested` | 53 |
| `artifact_claimed` | 9 |
| `robustness_challenge` | 52 |
| `mixed` | 605 |
| `computational_issue` | 37 |
| `supported` | 1053 |
| `uninformative` | 17 |
