// One paper and its flags.

import { logicMap } from './logicmap.js';
import { h, $, clear, severityChip, severityLabel, getParams, status } from './dom.js';
import { loadPaper, loadTaxonomy, taxonomyLookup, loadIndex, loadReplications, loadReproductions } from './data.js';
import { TIER_LABEL, recordLine, reportLink, proposeUrl, sizesLine } from './candidates.js';
import { neighbourhood } from './neighbourhood.js';

const IF_YOU_CITE = {
  critical: 'Do not rely on this work for the flagged finding.',
  major: 'Do not rely on the flagged conclusion as stated; check which parts still hold.',
  caution: 'Rely on the flagged result only with the stated limitation in mind.',
};
const SCOPE = { 'whole-paper': 'Whole paper', claim: 'Claim', figure: 'Figure', table: 'Table', dataset: 'Dataset' };
const TRIGGER = {
  proposal: 'Proposal',
  dispute: 'Dispute',
  reproposal: 'Re-proposal',
  'author-response': "Authors' response",
  'outside-event': 'Outside event',
  'capture-review': 'Capture review',
};

function copyButton(label, text) {
  const b = h('button', { type: 'button' }, label);
  b.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text);
      b.textContent = 'Copied';
      setTimeout(() => (b.textContent = label), 1500);
    } catch {
      window.prompt('Copy this:', text);
    }
  });
  return b;
}

function citation(p) {
  const authors = p.authors.length > 6 ? `${p.authors.slice(0, 6).join(', ')}, et al.` : p.authors.join(', ');
  return [authors, p.year ? `(${p.year}).` : null, p.title ? `${p.title}.` : null, p.journal ? `${p.journal}.` : null, p.doi ? `https://doi.org/${p.doi}` : null]
    .filter(Boolean)
    .join(' ');
}

function decisionLine(f) {
  if (f.source === 'community') {
    const verb = f.status === 'withdrawn' ? 'Withdrawn after dispute' : 'Verified';
    return `${verb}: ${f.votesHolds} of ${f.panel} reviewers found the flag holds · round ${f.round} · ${f.decided}`;
  }
  if (f.source === 'i4r') return `Reproduction report by the Institute for Replication${f.decided ? ` · ${f.decided}` : ''} · read from the report's summary or abstract, imported, not decided by a panel`;
  if (f.source === 'pubmed') return `Official notice recorded in PubMed (US National Library of Medicine)${f.decided ? ` · ${f.decided}` : ''} · not yet in Retraction Watch`;
  if (f.source === 'flora') return `Failed to replicate, recorded by FORRT's FLoRA (CC BY 4.0)${f.decided ? ` · first failed report ${f.decided}` : ''} · imported, not decided by a panel`;
  return `Official notice, recorded by Retraction Watch${f.decided ? ` · ${f.decided}` : ''}`;
}

function flagCard(f, lookup) {
  const type = lookup.types.get(f.key);
  const withdrawn = f.status === 'withdrawn';
  const card = h('article', { class: `card sev-${f.severity}${withdrawn ? ' withdrawn' : ''}` });
  card.append(
    h('div', { class: 'result-head' }, severityChip(f.severity), withdrawn ? h('span', { class: 'badge' }, 'Withdrawn') : null,
      h('span', { class: 'badge' }, f.source === 'community' ? 'Community flag' : f.source === 'flora' ? 'Replication (FLoRA)' : f.source === 'i4r' ? 'Reproduction (I4R)' : 'Official notice')),
    h('h3', null, `${type?.category.label ?? f.category} › `, h('a', { href: `guide.html#${f.key}`, title: type?.description }, type?.label ?? f.key)),
    h('p', null, f.summary),
  );
  const dl = h('dl');
  const row = (term, ...value) => dl.append(h('dt', null, term), h('dd', null, ...value));
  row('Scope', SCOPE[f.scope] ?? f.scope, f.scopeRef ? `: ${f.scopeRef}` : '');
  if (f.logic?.length) row('Why it lands here', logicMap(f.logic, { failLabel: type?.label ?? f.key }));
  const links = [...f.evidence.map((u) => [u, u]), ...(f.files ?? []).map((u) => [u, u.split('/').pop()])];
  if (links.length) {
    row('How we know', h('ul', null, links.map(([href, label]) => h('li', null, h('a', { href, rel: 'noopener noreferrer nofollow' }, label)))));
  }
  if (!withdrawn && IF_YOU_CITE[f.severity]) row('If you cite this', IF_YOU_CITE[f.severity]);
  row('Decision', decisionLine(f));
  if (f.reasoning?.length) row('Reviewers said', h('ul', null, f.reasoning.map((r) => h('li', null, r))));
  if (f.authorResponse) row("Authors' response", h('a', { href: f.authorResponse, rel: 'noopener noreferrer nofollow' }, 'Read the response'));
  card.append(dl);
  if (f.history?.length > 1 || (f.history?.length === 1 && f.source === 'community')) {
    card.append(
      h('details', null, h('summary', null, 'History'), h('ol', { class: 'timeline' }, f.history.map((r) =>
        h('li', null, `${r.decided} · ${TRIGGER[r.trigger] ?? r.trigger} · panel of ${r.panel} · ${r.votesHolds} found it holds · ${r.statusAfter}`),
      ))),
    );
  }
  return card;
}

async function relatedList(ids) {
  const index = await loadIndex();
  const byId = new Map(index.papers.map((r) => [r.i, r]));
  return h('ul', null, ids.map((x) => {
    const id = typeof x === 'string' ? x : x.id;
    const r = byId.get(id);
    const title = r?.t ?? (typeof x === 'object' ? x.title : null) ?? id;
    return h('li', null, r?.s ? severityChip(r.s) : null, ' ', h('a', { href: `paper.html?id=${encodeURIComponent(id)}` }, title));
  }));
}

const VERDICT = { successful: 'Replicated', failed: 'Failed to replicate', mixed: 'Mixed', flawed: 'Replicated, with a claimed artefact', robust: 'Robust', reproducible: 'Reproduced from the data', robustness_challenge: 'Robustness challenged', computational_issue: 'Not reproduced from the data', uninformative: 'No clear result' };

/** Credit for the sample and effect sizes beside the reports: FReD, RPCB or both. */
function sizesCredit(reports) {
  const used = new Set(reports.flatMap((x) => (x[5] ?? []).map((e) => e[6] ?? 'fred')));
  const parts = [];
  if (used.has('fred')) parts.push('FReD, the FORRT Replication Database (CC BY 4.0)');
  if (used.has('rpcb')) parts.push(['the ', h('a', { href: 'https://osf.io/e5nvr/', rel: 'noopener noreferrer' }, 'Reproducibility Project: Cancer Biology'), ' (Center for Open Science and Science Exchange, CC BY 4.0)']);
  if (!parts.length) return '';
  return [', with sample and effect sizes from ', parts[0], parts[1] ? [' and ', parts[1]] : ''];
}

/** The replication record, from FLoRA: a neutral block apart from the flags. */
function replicationSection(doi, r) {
  return [
    h('h2', null, 'Replication record'),
    h('p', null, `${TIER_LABEL[r.tier] ?? r.tier}: ${recordLine(r.counts)} (FORRT FLoRA).`),
    h('ul', null, r.reports.map(([id, v, year, title, sev, effects]) => h('li', null, `${VERDICT[v] ?? v}: `,
      reportLink(id) ? h('a', { href: reportLink(id), rel: 'noopener noreferrer nofollow' }, title || id) : title || id,
      year ? ` (${year})` : '', sev ? [' ', severityChip(sev), ' ', h('a', { href: `paper.html?id=${encodeURIComponent(`doi:${id}`)}` }, 'this report is in the register')] : null,
      sizesLine(effects) ? h('span', { class: 'hint' }, h('br'), sizesLine(effects)) : null))),
    r.queue ? h('p', null, h('a', { href: proposeUrl('member/propose.html', doi, r) }, 'Propose a flag from these replications')) : null,
    h('p', { class: 'hint' }, 'From FLoRA, the FORRT Library of Reproduction and Replication Attempts (',
      h('a', { href: 'https://forrt.org/', rel: 'noopener noreferrer' }, 'FORRT'), ', ', h('a', { href: 'https://doi.org/10.5281/zenodo.24461022', rel: 'noopener noreferrer' }, 'doi:10.5281/zenodo.24461022'),
      ', CC BY 4.0)', sizesCredit(r.reports), '.'),
  ].filter(Boolean); // append() would print a null as text
}

async function init() {
  const root = $('#paper');
  const id = getParams().get('id');
  if (!id) return status(root, 'No paper selected. Search for one on the Browse page.', 'error');
  let paper, taxonomy;
  try {
    [paper, taxonomy] = await Promise.all([loadPaper(id), loadTaxonomy()]);
  } catch (e) {
    return status(root, `This page could not be loaded: ${e.message}`, 'error');
  }
  const doiOf = (x) => (x.startsWith('doi:') ? x.slice(4) : null);
  const replications = await loadReplications().catch(() => null);
  const rep = replications?.papers[doiOf(paper?.id ?? id) ?? ''] ?? null;
  const reproductions = await loadReproductions().catch(() => null);
  const i4r = reproductions?.papers[doiOf(paper?.id ?? id) ?? ''] ?? null;
  const i4rSection = () => (i4r ? [
    h('h2', null, 'Reproduction reports'),
    h('ul', null, i4r.map((x) => h('li', null, `${x.label}: `, h('a', { href: x.url, rel: 'noopener noreferrer' }, x.name ?? `I4R discussion paper ${x.number}`), x.year ? ` (${x.year})` : ''))),
    h('p', { class: 'hint' }, 'From the ', h('a', { href: 'https://i4replication.org/', rel: 'noopener noreferrer' }, 'Institute for Replication'), ", from its discussion papers and its reports on ", h('a', { href: 'https://zenodo.org/communities/i4r-reports/', rel: 'noopener noreferrer' }, 'Zenodo'), " (CC BY 4.0). Episto's reading of each report's summary or abstract; follow the link to read the report."),
  ] : []);
  if (!paper && (rep || i4r)) {
    if (!rep) {
      clear(root).append(h('h1', null, doiOf(id)), h('p', null, 'Not flagged: no retraction, official notice or verified flag.'), ...i4rSection());
      return;
    }
    document.title = `${rep.title ?? doiOf(id)} · Episto`;
    clear(root).append(
      h('h1', null, rep.title ?? doiOf(id)),
      h('p', { class: 'meta' }, [rep.journal, rep.year].filter(Boolean).join(' · '), ' · ', h('a', { href: `https://doi.org/${doiOf(id)}`, rel: 'noopener noreferrer' }, `doi:${doiOf(id)}`)),
      rep.tier === 'supported' ? h('p', null, h('span', { class: 'chip chip-replicated' }, 'Replicated'), ' Not flagged: no retraction, official notice or verified flag.')
        : h('p', null, 'Not flagged: no retraction, official notice or verified flag.'),
      ...replicationSection(doiOf(id), rep),
      ...i4rSection(),
    );
    return;
  }
  if (!paper) return status(root, 'This paper is not in the list. It has no retractions or verified flags.', 'info');
  const lookup = taxonomyLookup(taxonomy);
  document.title = `${paper.title ?? paper.doi} · Episto`;
  clear(root);

  const meta = [paper.authors.slice(0, 8).join(', ') + (paper.authors.length > 8 ? ', et al.' : ''), paper.journal, paper.year].filter(Boolean).join(' · ');
  root.append(
    h('h1', null, paper.title ?? paper.doi),
    h('p', { class: 'meta' }, meta, paper.doi ? [' · ', h('a', { href: `https://doi.org/${paper.doi}`, rel: 'noopener noreferrer' }, `doi:${paper.doi}`)] : null),
    h('div', { class: 'row no-print' },
      paper.doi ? copyButton('Copy DOI', paper.doi) : null,
      copyButton('Copy citation', citation(paper)),
      copyButton('Copy link', location.href),
      taxonomy.contact ? h('a', { class: 'button', href: `mailto:${taxonomy.contact}?subject=${encodeURIComponent(`Episto: ${paper.id}`)}` }, 'Report a problem') : null,
    ),
  );

  const active = paper.flags.filter((f) => f.status !== 'withdrawn');
  const withdrawn = paper.flags.filter((f) => f.status === 'withdrawn');
  if (paper.severity) root.append(h('p', null, 'Overall: ', severityChip(paper.severity)));
  const map = neighbourhood({
    builds: paper.propagated,
    reports: [
      ...(rep?.reports ?? []).map(([rid, v, year, title]) => ({ href: reportLink(rid) ?? '#', kind: v === 'failed' ? 'failed' : v === 'successful' || v === 'robust' || v === 'reproducible' ? 'holds' : 'other', label: `${VERDICT[v] ?? v}: ${title || rid}${year ? ` (${year})` : ''} (FORRT FLoRA)`, text: `${VERDICT[v] ?? v}${year ? ` ${year}` : ''}` })),
      ...(i4r ?? []).map((x) => ({ href: x.url, kind: x.reading === 'failed' || x.reading === 'not-robust' ? 'failed' : x.reading === 'holds' ? 'holds' : 'other', label: `${x.label}: ${x.name ?? `I4R discussion paper ${x.number}`}`, text: x.number ? `I4R ${x.number}` : 'I4R' })),
    ],
    // From the paper's own year: earlier citing dates are errors in the links.
    years: (paper.citations?.years ?? []).filter(([y]) => !paper.year || y >= paper.year),
    notice: paper.citations?.notice ?? null,
  });
  if (map) root.append(h('h2', null, 'Its neighbourhood'), map);
  if (active.length) {
    root.append(h('h2', null, `${active.length} flag${active.length === 1 ? '' : 's'}`));
    for (const f of active) root.append(flagCard(f, lookup));
  }
  if (paper.propagated.length) {
    root.append(
      h('h2', null, 'Builds on flagged work'),
      h('p', null, `This paper cites ${paper.propagated.length} paper${paper.propagated.length === 1 ? '' : 's'} flagged ${severityLabel('critical')} or ${severityLabel('major')}:`),
      await relatedList(paper.propagated),
    );
  }
  if (withdrawn.length) {
    root.append(h('h2', null, 'Withdrawn flags'), h('p', { class: 'hint' }, 'These flags were verified once and later withdrawn after a dispute.'));
    for (const f of withdrawn) root.append(flagCard(f, lookup));
  }
  if (rep) root.append(...replicationSection(paper.doi, rep));
  root.append(...i4rSection());
  if (paper.citations?.total) {
    const c = paper.citations;
    root.append(
      h('h2', null, 'Cited since'),
      h('p', null, `Cited by ${c.total.toLocaleString('en')} paper${c.total === 1 ? '' : 's'} in the open citation links`,
        c.notice ? `; ${c.after.toLocaleString('en')} of them dated after the first Critical or Major notice (${c.notice}).` : '.'),
      h('p', { class: 'hint' }, 'From ', h('a', { href: `https://opencitations.net/index/search?text=${encodeURIComponent(paper.doi)}&rule=citeddoi`, rel: 'noopener noreferrer' }, 'OpenCitations'),
        `, as of ${c.fetched}. A citation is not always reliance: work is also cited to discuss or correct it.`),
    );
  }
  if (paper.citedBy.length) {
    root.append(
      h('h2', null, 'Papers citing this'),
      h('p', { class: 'hint' }, 'From reference lists contributed to Episto.'),
      await relatedList(paper.citedBy),
    );
  }
  root.append(h('p', { class: 'hint' }, 'A flag describes a specific problem with specific work, not a judgement of the authors. Authors can respond; see About.'));
}

init();
