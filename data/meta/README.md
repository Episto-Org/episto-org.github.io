# Episto meta-research export

Released under CC0 with each monthly build. Cite the build month: these files
change every month.

## Read this first: selection

Community flags are not a sample of research. They show what members chose to
check and what lottery panels upheld. Counts here say how often a problem was
*found and upheld*, not how common it is. Official notices (retractions,
expressions of concern) come from Retraction Watch, and from PubMed where
Retraction Watch has not recorded them yet, and carry their own
selection. Prevalence needs a random sample: Episto projects draw one.

## Files

- **counts.csv**: one row per combination of source (community, notice,
  flora or i4r), category, type, severity, status, domain, field and
  publication year, with the number of flags.
- **rounds.csv**: one row per decided round of a community flag, rejected
  ones included: category, type, field, round, trigger, panel size, the votes
  the round needed, the votes finding the flag holds, and the outcome. No
  member data: who sat and how each voted stay sealed.
- **logic.jsonl**: one line per community flag with a logic tree: the
  paper's DOI, the flag type, severity, status, and the steps. Steps are in
  the proposer's own words (claims paraphrased, at most 30 words, with
  where they are in the paper), never the paper's text:
  - `{"claim", "where", "rests_on"}`: what the paper claims, and on which
    evidence (numbers of the flag's evidence entries);
    `"central"` (1, 2, 3...) puts a claim on the spine: the central claims
    the paper builds on, in order, each holding up the next;
  - `{"cites", "for"}`: the claim rests on another paper (DOI);
  - `{"fails", "because"}`: the flag's failure, shown by which evidence;
  - `{"so"}`: what falls with it.
  Any step may carry `"to"`: arrows, by step number, from cause to effect.
  Each line also gives `expressions` (which known formula each calculation
  step is, by id from lib/expressions.js), `load_bearing` (the claim the failure breaks) and
  `notation`, the tree as one line of logic: C claims, P other papers, F
  the failure, S consequences, E evidence; → supports, ⊣ breaks, ⊢ shows; and
  after ∴, what falls with the load-bearing claim.
- **dependencies.csv**: paper-to-paper links: `citing_doi`, `cited_doi`,
  and `via`: `logic` (a flagged claim rests on the cited paper) or
  `references` (a reference list submitted to Episto cites a paper
  flagged Critical or Major). Reference lists are counted only when members
  submitted them; the checker collects nothing.
- **citations.csv.gz**: every open citation link to a paper flagged
  Critical or Major, from OpenCitations (CC0): `citing_doi`, `cited_doi`,
  `citing_date` (the citing paper's date), `notice_date` (the cited
  paper's first Critical or Major notice) and `after_notice` (yes, no, or
  empty when a date is missing). A citation is not always reliance: work is
  also cited to discuss or correct it. Coverage follows the reference lists
  publishers deposit: strong for recent journal articles, thinner for books,
  older work and some publishers.
- **population.csv**: the research population from OpenAlex (CC0), so counts
  can become rates: works with a DOI by `year`, `domain` and `field`
  (OpenAlex primary topic), and `retracted_in_openalex`, the works OpenAlex
  marks as retracted. counts.csv uses the same fields, so a share is flags
  over works for the same domain, field and year. Cite OpenAlex (Priem,
  Piwowar & Orr 2022, arXiv:2205.01833). The selection note above still
  applies: a rate of *found* problems, not of problems.
- Each source is credited in its own column or file: Retraction Watch
  and PubMed (notices; the flag CSV's source column tells them apart), FORRT's FLoRA and FReD (replications, CC BY 4.0, in data/flora/
  and data/fred/), the Reproducibility Project: Cancer Biology (cancer
  biology effects, CC BY 4.0, in data/rpcb/), the Institute for Replication
  (reproductions), OpenCitations and OpenAlex (CC0).
