# RPCB snapshot

Effect-level results from the Reproducibility Project: Cancer Biology, by the Center for Open Science and Science Exchange (CC BY 4.0): the final analysis tables at
<https://osf.io/e5nvr/>, reported in Errington et al. (2021), "Investigating the
replicability of preclinical cancer biology", eLife,
<https://doi.org/10.7554/eLife.71601>. Licensed CC BY 4.0: credit the Reproducibility
Project: Cancer Biology when you use this file. It is not part of Episto's CC0
data.

- Source: https://osf.io/e5nvr/
- Taken: 2026-12-19
- SHA-256 of "RP_CB Final Analysis - Paper level data.csv": `0a7936525dabb0a4b39210fbd4c755be96c457fbf49d2c076c7fd754e9aa4b9b`
- SHA-256 of "RP_CB Final Analysis - Effect level data.csv": `111a99b2fa5834161f48fc3038b96545dcc75dbdb8e5bff1736bd26bc40c9465`
- 53 papers in the project, 23 with replicated effects; 23 matched to a DOI through FLoRA
- 188 effects; 188 kept

Columns: `effect_uid` is RPCB's paper, experiment, effect and internal
replication numbers; `doi_o` the original paper and `doi_r` the
replication report; `description` RPCB's own; `n` the sample size and
`es` the effect size, `_o` for the original and `_r` for the
replication, standardised (RPCB's SMD columns) where RPCB computed them;
`expected` and `observed` the direction of the original and of the
replication, in RPCB's words (Null-positive: not significant, in the
original's direction); `p` the p-values. Shown beside replication reports
so a reader can judge their power; Episto computes no verdict from them. The
verdicts on each paper come from FLoRA.
