// The proposal queue: papers whose replication record makes a flag worth
// proposing, from FORRT's FLoRA. Not flags: a member reads the reports,
// proposes one, and a lottery panel decides.

import { h, $, clear, status } from './dom.js';
import { loadReplications } from './data.js';

export const TIER_LABEL = {
  repeated_failure: 'Failed to replicate in two or more independent teams',
  failed: 'Failed to replicate',
  contested: 'Replications disagree',
  artifact_claimed: 'Replicated, with a claimed artefact',
  robustness_challenge: 'Robustness challenged',
  mixed: 'Mixed replication results',
  computational_issue: 'Not reproduced from the same data',
  supported: 'Replicated',
};
const QUEUE_NOTE = {
  robustness_challenge: 'Proposed as "Result depends on arbitrary choices". Read the report first.',
  computational_issue: 'Proposed as "Results not reproduced from the same data". Check that the difference matters.',
  artifact_claimed: 'Needs reading: the fitting flag type varies, so choose it on the form.',
};
const QUEUES = Object.keys(QUEUE_NOTE);
const PAGE = 50;

/** "7 failed, 0 successful, 0 mixed", and any other result recorded. */
export function recordLine(c) {
  const parts = [`${c.failed} failed`, `${c.successful} successful`, `${c.mixed} mixed`];
  if (c.flawed) parts.push(`${c.flawed} successful but said to be an artefact`);
  if (c.robustness) parts.push(`${c.robustness} robustness challenge${c.robustness === 1 ? '' : 's'}`);
  if (c.computational) parts.push(`${c.computational} not reproduced from the data`);
  if (c.reproducible) parts.push(`${c.reproducible} reproduced from the data`);
  if (c.robust) parts.push(`${c.robust} robust to other analyses`);
  return parts.join(', ');
}

const round = (x) => (x == null ? '?' : String(Math.round(x * 100) / 100));
const num = (x) => (x == null ? '?' : Math.abs(x) >= 1000 ? x.toLocaleString('en') : String(x));
/** Whose sizes they are, by the source each effect names. */
export const SIZES_SOURCE = { fred: 'FReD', rpcb: 'RPCB' };
/** "n 33 → 2,986; r −0.43 → b (unstd) 0.64": original, then replication, from FReD or RPCB. */
export function sizesLine(effects) {
  if (!effects?.length) return null;
  const from = [...new Set(effects.map((e) => SIZES_SOURCE[e[6] ?? 'fred'] ?? e[6]))].join(' and ');
  const parts = effects.slice(0, 3).map(([no, nr, eo, to, er, tr]) => {
    const n = no != null || nr != null ? `n ${num(no)} → ${num(nr)}` : null;
    const es = eo != null || er != null ? `${to ?? 'effect'} ${round(eo)} → ${tr && tr !== to ? `${tr} ` : ''}${round(er)}` : null;
    return [n, es].filter(Boolean).join(', ');
  }).filter(Boolean);
  if (!parts.length) return null;
  return `${parts.join('; ')}${effects.length > 3 ? `; and ${effects.length - 3} more effects` : ''} (original → replication, ${from})`;
}

export const reportLink = (id) => (/^https?:/.test(id) ? id : /^10\./.test(id) ? `https://doi.org/${id}` : null);

/** A proposal form started from a record: DOI, type and report links; the rest is the member's. */
export function proposeUrl(base, doi, r) {
  // Report links to start the evidence from.
  const u = new URL(base, location.href);
  u.searchParams.set('doi', doi);
  if (r.queue?.type) u.searchParams.set('type', r.queue.type);
  const ids = r.failedReports.length ? r.failedReports : r.reports.filter(([, v]) => v !== 'successful').map(([id]) => id);
  const links = ids.map(reportLink).filter(Boolean);
  if (links.length) u.searchParams.set('links', links.join('\n'));
  u.searchParams.set('from', 'flora');
  return u.pathname + u.search;
}

let all = [];
let shown = PAGE;

function card([doi, r]) {
  const ids = r.failedReports.length ? r.failedReports : r.reports.map(([id]) => id);
  return h('li', { class: 'card' },
    h('div', { class: 'result-head' }, h('span', { class: 'badge' }, TIER_LABEL[r.tier] ?? r.tier)),
    h('p', null, h('a', { href: `../paper.html?id=${encodeURIComponent(`doi:${doi}`)}` }, r.title || doi)),
    h('p', { class: 'hint' }, [r.journal, r.year, `doi:${doi}`].filter(Boolean).join(' · ')),
    h('p', null, `Replication record: ${recordLine(r.counts)}${r.counts.teams ? `; ${r.counts.teams} independent teams failed to replicate it` : ''}.`),
    ids.length ? h('p', { class: 'hint wrap' }, 'Reports: ', ids.slice(0, 4).flatMap((id, k) => [k ? ', ' : '',
      reportLink(id) ? h('a', { href: reportLink(id), rel: 'noopener noreferrer nofollow' }, id.replace(/^https?:\/\//, '')) : id]),
    ids.length > 4 ? ` and ${ids.length - 4} more` : '') : null,
    r.reports.some(([, , , , , e]) => sizesLine(e)) ? h('p', { class: 'hint' }, r.reports.map(([, , , , , e]) => sizesLine(e)).find(Boolean)) : null,
    h('p', { class: 'hint' }, QUEUE_NOTE[r.tier]),
    h('div', { class: 'row' }, h('a', { class: 'button', href: proposeUrl('propose.html', doi, r) }, 'Propose this flag')),
  );
}

function render() {
  const tier = $('#tier').value;
  const q = $('#q').value.trim().toLowerCase();
  const rows = all.filter(([, r]) => r.tier === tier && (!q || `${r.title} ${r.journal ?? ''}`.toLowerCase().includes(q)));
  $('#count').textContent = `${rows.length.toLocaleString('en')} paper${rows.length === 1 ? '' : 's'} to propose`;
  clear($('#list')).append(...rows.slice(0, shown).map(card));
  $('#more').hidden = rows.length <= shown;
}

async function init() {
  let data;
  try {
    data = await loadReplications();
  } catch (e) {
    return status($('#count'), `The replication records could not be loaded: ${e.message}`, 'error');
  }
  if (!data) return status($('#count'), 'No replication records in this build.', 'info');
  all = Object.entries(data.papers).filter(([, r]) => r.queue)
    .sort(([, a], [, b]) => b.counts.teams - a.counts.teams || b.counts.failed - a.counts.failed || (a.title < b.title ? -1 : 1));
  const counts = Object.fromEntries(QUEUES.map((t) => [t, all.filter(([, r]) => r.tier === t).length]));
  const sel = $('#tier');
  sel.append(...QUEUES.filter((t) => counts[t]).map((t) => h('option', { value: t }, `${TIER_LABEL[t]} (${counts[t].toLocaleString('en')})`)));
  sel.addEventListener('change', () => { shown = PAGE; render(); });
  $('#q').addEventListener('input', () => { shown = PAGE; render(); });
  $('#more').addEventListener('click', () => { shown += PAGE; render(); });
  render();
}

if (document.querySelector('#list.candidates')) init();
