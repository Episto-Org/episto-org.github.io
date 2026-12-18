// The flag builder: a form that writes a valid flag file.

import { logicMap, logicHelp, targetsFor } from './logicmap.js';
import { calcRows } from '../lib/logic.js';
import { EXPRESSION_GROUPS, GROUP_FOR_CATEGORY, recognise } from '../lib/expressions.js';
import { normalizeDoi, doiSlug } from '../lib/doi.js';
import { h, $, clear, severityChip, download } from './dom.js';
import { loadTaxonomy } from './data.js';

let tax;
let current = null; // selected type
let category = null;

// ------------------------------------------------------------ YAML output
// JSON strings are valid YAML scalars, so every string is written as JSON.

function yamlScalar(v) {
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (/^[a-z][a-z0-9-]*$/.test(v) && !['true', 'false', 'null', 'yes', 'no', 'on', 'off'].includes(v)) return v;
  return JSON.stringify(v);
}

function toYaml(value, indent = '') {
  const out = [];
  for (const [k, v] of Object.entries(value)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      if (v.length === 0) {
        out.push(`${indent}${k}: []`);
        continue;
      }
      out.push(`${indent}${k}:`);
      for (const item of v) {
        if (typeof item === 'object') {
          const lines = toYaml(item, `${indent}    `).split('\n');
          out.push(`${indent}  - ${lines[0].trimStart()}`, ...lines.slice(1));
        } else {
          out.push(`${indent}  - ${yamlScalar(item)}`);
        }
      }
    } else if (typeof v === 'object' && v !== null) {
      out.push(`${indent}${k}:`, toYaml(v, `${indent}  `));
    } else {
      out.push(`${indent}${k}: ${yamlScalar(v)}`);
    }
  }
  return out.join('\n');
}

// ------------------------------------------------------------ the form

async function lookup() {
  const doi = normalizeDoi($('#doi').value);
  const status = $('#lookup-status');
  if (!doi) {
    status.textContent = 'That does not look like a DOI.';
    return;
  }
  status.textContent = 'Looking up…';
  try {
    const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) throw new Error(res.status === 404 ? 'not found at Crossref' : `HTTP ${res.status}`);
    const w = (await res.json()).message;
    $('#title').value = (w.title?.[0] ?? '').replace(/\s+/g, ' ').trim();
    $('#authors').value = (w.author ?? []).map((a) => [a.family, a.given].filter(Boolean).join(' ') || a.name).filter(Boolean).join('\n');
    $('#year').value = w.issued?.['date-parts']?.[0]?.[0] ?? '';
    $('#journal').value = w['container-title']?.[0] ?? '';
    status.textContent = 'Filled in from Crossref. Check it.';
  } catch (e) {
    status.textContent = `Lookup failed (${e.message}). Fill in the fields by hand.`;
  }
  update();
}

function renderCategories() {
  const box = clear($('#categories'));
  for (const c of tax.categories) {
    const tile = h('button', { type: 'button', class: 'tile', role: 'radio', 'aria-checked': String(category?.id === c.id) },
      h('strong', null, c.label), h('span', { class: 'q' }, c.question));
    tile.addEventListener('click', () => {
      category = c;
      current = null;
      renderCategories();
      renderTypes();
      renderEvidence();
      update();
    });
    box.appendChild(tile);
  }
}

function renderTypes() {
  const box = clear($('#types'));
  clear($('#type-info'));
  if (!category) return;
  const list = h('div', { class: 'types', role: 'radiogroup', 'aria-label': 'Type' });
  for (const t of category.types) {
    const input = h('input', { type: 'radio', name: 'type', value: t.id, checked: current?.id === t.id });
    input.addEventListener('change', () => {
      current = t;
      renderTypeInfo();
      renderEvidence();
      update();
    });
    list.appendChild(h('label', null, input, h('span', null, h('strong', null, t.label), ` · ${t.description}`)));
  }
  box.appendChild(list);
  renderTypeInfo();
}

function renderTypeInfo() {
  const box = clear($('#type-info'));
  if (!current) return;
  box.append(h('p', null, 'Allowed severities: ', current.severity.map((s) => [severityChip(s), ' '])));
  if (current.not_enough) {
    box.append(h('div', { class: 'notice' }, h('strong', null, 'Not enough on its own'), h('ul', null, current.not_enough.map((n) => h('li', null, n)))));
  }
}

function renderEvidence() {
  const box = clear($('#evidence'));
  if (!current) {
    box.appendChild(h('p', { class: 'hint' }, 'Choose what is wrong first.'));
    return;
  }
  current.evidence.forEach((item, i) => {
    const alt = /^Or\b/.test(item) || /^Or\b/.test(current.evidence[i + 1] ?? '');
    box.appendChild(
      h('div', { class: 'evidence-item stack', 'data-item': i + 1 },
        h('p', null, h('strong', null, `${i + 1}. ${item}`), alt ? h('span', { class: 'hint' }, ' (answer at least one of the alternatives)') : null),
        h('label', { for: `ev-text-${i}` }, 'What it shows'),
        h('textarea', { id: `ev-text-${i}`, class: 'short' }),
        h('label', { for: `ev-urls-${i}` }, 'Links ', h('span', { class: 'hint' }, 'one per line')),
        h('textarea', { id: `ev-urls-${i}`, class: 'short', spellcheck: 'false' }),
        h('label', { for: `ev-files-${i}` }, 'Evidence file names ', h('span', { class: 'hint' }, 'comma-separated, e.g. grim.csv. Images and PDFs are excerpts: crop to what the flag needs, at most 10 pages for the whole flag.')),
        h('input', { id: `ev-files-${i}`, type: 'text', class: 'wide', spellcheck: 'false' }),
        h('label', { for: `ev-quote-${i}` }, 'Quote from the paper ', h('span', { class: 'hint' }, 'optional, word for word; at most 300 words for the whole flag')),
        h('textarea', { id: `ev-quote-${i}`, class: 'short' }),
        h('label', { for: `ev-page-${i}` }, 'Where in the paper ', h('span', { class: 'hint' }, 'page, figure or table; needed for a quote, an image or a PDF')),
        h('input', { id: `ev-page-${i}`, type: 'text', class: 'wide' }),
      ),
    );
  });
}

// The optional logic tree: one row per step, built mostly from the map.
const STEP_FIELDS = {
  claim: [['claim', 'What does the paper claim? (your own words)'], ['where', 'Where in the paper? (page, section, figure or table)'], ['rests_on', 'Which of your evidence supports it? (numbers, optional)']],
  cites: [['cites', 'The other paper\'s DOI'], ['for', 'What it is used for (optional)']],
  calc: [['calc', 'The number, as a formula, e.g. mean = total / n'], ['why', 'Why this number (optional)'], ['paper', 'The paper\'s own number or formula here (optional)'], ['error', 'What went wrong, if it differs (optional)']],
  fails: [['because', 'Which of your evidence shows it? (numbers)']],
  so: [['so', 'What follows from it?']],
};

const ROLE_TITLE = { claim: 'The paper claims', cites: 'It rests on another paper', calc: 'A number', fails: 'It breaks here', so: 'What follows' };
const LETTER = { claim: 'C', cites: 'P', calc: 'M', fails: 'F', so: 'S' };
let selectedStep = null;
// The expression menu stays on the group last chosen; it starts on the
// group that fits the flag's category.
let lastGroup = null;
/** The menu of known expressions in a calculation step: groups, then formulas. */
function calcMenu(row) {
  const box = h('div', { class: 'calc-menu stack' });
  const draw = () => {
    clear(box);
    const groupId = lastGroup ?? GROUP_FOR_CATEGORY[category?.id] ?? 'arithmetic';
    const group = EXPRESSION_GROUPS.find((g) => g.id === groupId) ?? EXPRESSION_GROUPS[0];
    const tabs = h('div', { class: 'row calc-groups', role: 'tablist' }, EXPRESSION_GROUPS.map((g) => {
      const b = h('button', { type: 'button', role: 'tab', 'aria-selected': String(g.id === group.id), title: g.label, class: 'calc-icon' }, g.icon);
      b.addEventListener('click', () => {
        lastGroup = g.id;
        draw();
      });
      return b;
    }));
    const items = h('div', { class: 'row calc-items' }, group.items.map((item) => {
      const b = h('button', { type: 'button', title: item.how }, item.label);
      b.addEventListener('click', () => {
        lastGroup = group.id;
        row.querySelector('[data-name="calc"]').value = item.expr;
        const why = row.querySelector('[data-name="why"]');
        if (!why.value.trim()) why.value = item.how.split(/(?<=\.)\s/)[0].slice(0, 140);
        refreshLogic();
        update();
      });
      return b;
    }));
    box.append(h('p', { class: 'hint' }, `${group.icon} ${group.label}: choose a formula, then rename its values to the paper's.`), tabs, items);
  };
  draw();
  return box;
}

const logicRows = () => [...document.querySelectorAll('#logic .logic-step')];

/**
 * Keeps every arrow pointing at the same step when steps are inserted or
 * removed: `map` turns an old step number into its new one (or null).
 */
function carryArrows(rows, prior, map) {
  rows.forEach((row, i) => {
    if (!row.isConnected) return;
    row.dataset.preset = JSON.stringify((prior[i]?.to ?? []).map(map).filter(Boolean));
    clear(row.querySelector('.arrows'));
  });
}

/**
 * Adds a step. `to`: steps it points to; `from`: a step that should point
 * to it; `before`: insert before that step (a number a formula uses must
 * come first). Numbers are as they are before the step is added.
 */
function addStep(kind, { to = [], from = null, before = null } = {}) {
  const rows = logicRows();
  const prior = draftSteps();
  const at = before ? before - 1 : rows.length;
  const map = (n) => (n - 1 >= at ? n + 1 : n);
  const row = h('div', { class: 'logic-step stack', 'data-kind': kind },
    h('p', null, h('strong', { class: 'step-name' }, ''), ` ${ROLE_TITLE[kind]}`),
    ...STEP_FIELDS[kind].map(([name, label]) => h('label', null, label, h('input', { type: 'text', 'data-name': name, autocomplete: 'off' }))),
    kind === 'calc' ? h('p', { class: 'calc-value hint', 'aria-live': 'polite' }) : null,
    kind === 'calc' ? h('p', { class: 'calc-known hint' }) : null,
    h('details', { class: 'arrows-box' }, h('summary', null, 'Arrows (set for you)'), h('div', { class: 'arrows stack' })));
  if (kind === 'calc') row.insertBefore(calcMenu(row), row.children[1]);
  const remove = h('button', { type: 'button' }, 'Remove');
  remove.addEventListener('click', () => removeStep(row));
  row.append(remove);
  row.addEventListener('input', (ev) => {
    if (ev.target.type !== 'checkbox' && ev.target.type !== 'radio') refreshLogic(false);
    else refreshLogic();
    update();
  });
  carryArrows(rows, prior, map);
  row.dataset.preset = JSON.stringify(to.map(map));
  if (before) $('#logic').insertBefore(row, rows[at]);
  else $('#logic').append(row);
  if (from) {
    const source = rows[from - 1];
    source.dataset.preset = JSON.stringify([...JSON.parse(source.dataset.preset ?? '[]'), at + 1]);
  }
  selectedStep = String(at + 1);
  refreshLogic();
  update();
  row.scrollIntoView({ block: 'center', behavior: 'smooth' });
  row.querySelector('input[type="text"]')?.focus({ preventScroll: true });
}

function removeStep(row) {
  const rows = logicRows();
  const prior = draftSteps();
  const k = rows.indexOf(row) + 1;
  row.remove();
  carryArrows(rows, prior, (n) => (n === k ? null : n > k ? n - 1 : n));
  if (selectedStep === String(k)) selectedStep = null;
  refreshLogic();
  update();
}

const ordinal = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

/** What can be added from the step chosen on the map: only what fits there. */
function renderActions(steps) {
  const box = clear($('#logic-actions'));
  if (!selectedStep) return;
  const btn = (label, fn, cls) => {
    const b = h('button', { type: 'button', class: cls }, label);
    b.addEventListener('click', fn);
    return b;
  };
  if (selectedStep.startsWith('E')) {
    box.append(h('p', null, h('strong', null, selectedStep), ` is your evidence item ${selectedStep.slice(1)}.`),
      btn('Show it', () => document.querySelector(`#evidence [data-item="${selectedStep.slice(1)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })));
    return;
  }
  const n = Number(selectedStep);
  const step = steps[n - 1];
  const row = logicRows()[n - 1];
  if (!step || !row) return;
  const kind = row.dataset.kind;
  const edit = btn('Edit', () => {
    row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    row.querySelector('input[type="text"]')?.focus({ preventScroll: true });
  });
  const remove = btn('Remove', () => removeStep(row));
  const head = h('p', null, h('strong', null, `${LETTER[kind]}${n} `), ROLE_TITLE[kind], step.claim || step.so ? `: ${step.claim || step.so}` : '');
  const groups = [];
  const failsAt = steps.findIndex((s) => 'fails' in s);
  if (kind === 'claim') {
    // The spine: central claims in the order they build the paper's machine.
    const spineRows = logicRows().filter((r) => r.dataset.central).sort((a, b) => Number(a.dataset.central) - Number(b.dataset.central));
    const place = spineRows.indexOf(row);
    const renumber = (order) => {
      // The spine order replaces any arrows drawn between its claims.
      const on = order.map((r) => logicRows().indexOf(r) + 1);
      logicRows().forEach((r, i) => {
        if (!on.includes(i + 1)) return;
        r.dataset.preset = JSON.stringify((steps[i]?.to ?? []).filter((t) => !on.includes(t)));
        clear(r.querySelector('.arrows'));
      });
      order.forEach((r, k) => { r.dataset.central = String(k + 1); });
      refreshLogic();
      update();
    };
    const swap = (d) => {
      const order = [...spineRows];
      [order[place], order[place + d]] = [order[place + d], order[place]];
      renumber(order);
    };
    groups.push(h('p', { class: 'hint' }, place < 0
      ? 'Is it one of the central claims the paper builds, in order?'
      : `Central claim ${place + 1} of ${spineRows.length}: it holds up the next.`), h('div', { class: 'row' },
      place < 0 ? btn(`Put it on the spine (${ordinal(spineRows.length + 1)})`, () => renumber([...spineRows, row]))
        : btn('Take it off the spine', () => {
          delete row.dataset.central;
          renumber(spineRows.filter((r) => r !== row));
        }),
      place >= 0 ? btn('The next central claim', () => {
        addStep('claim');
        const added = logicRows().at(-1);
        added.dataset.central = String(place + 1.5);
        renumber([...spineRows.slice(0, place + 1), added, ...spineRows.slice(place + 1)]);
      }, 'primary') : null,
      place > 0 ? btn('Earlier', () => swap(-1)) : null,
      place >= 0 && place < spineRows.length - 1 ? btn('Later', () => swap(1)) : null));
    groups.push(h('p', { class: 'hint' }, 'What does it rest on?'), h('div', { class: 'row' },
      btn('Another claim', () => addStep('claim', { to: [n] })),
      btn('Another paper', () => addStep('cites', { to: [n] })),
      btn('A number', () => addStep('calc', { to: [n] }))));
    groups.push(h('div', { class: 'row' },
      btn('What follows from it?', () => addStep('so', { from: n })),
      failsAt < 0 ? btn('It breaks here', () => addStep('fails', { to: [n] }), 'primary')
        : (steps[failsAt].to ?? []).includes(n) ? null
          : btn('Move the break here', () => {
            const f = logicRows()[failsAt];
            f.dataset.preset = JSON.stringify([n]);
            clear(f.querySelector('.arrows'));
            refreshLogic();
            update();
          })));
  } else if (kind === 'calc') {
    groups.push(h('div', { class: 'row' }, btn('A number it uses', () => addStep('calc', { before: n }))));
  } else if (kind === 'so') {
    groups.push(h('div', { class: 'row' }, btn('What follows from it?', () => addStep('so', { from: n }))));
  } else if (kind === 'fails') {
    groups.push(h('div', { class: 'row' }, btn('Which evidence shows it?', () => {
      row.scrollIntoView({ block: 'center', behavior: 'smooth' });
      row.querySelector('[data-name="because"]')?.focus({ preventScroll: true });
    })));
  }
  box.append(head, ...groups, h('div', { class: 'row' }, edit, remove));
}

/** Steps as written so far, with their arrows (for the map, before checking). */
function draftSteps() {
  const numbers = (v) => v.split(/[\s,]+/).filter(Boolean).map(Number).filter(Number.isInteger);
  // The spine's order, renumbered 1, 2, 3... whatever was removed between.
  const spine = logicRows().filter((r) => r.dataset.central).sort((a, b) => Number(a.dataset.central) - Number(b.dataset.central));
  return [...document.querySelectorAll('#logic .logic-step')].map((row) => {
    const get = (name) => row.querySelector(`[data-name="${name}"]`)?.value.trim() ?? '';
    const drawn = row.querySelectorAll('.arrows input');
    const to = drawn.length ? [...row.querySelectorAll('.arrows input:checked')].map((c) => Number(c.value)) : JSON.parse(row.dataset.preset ?? '[]');
    const arrows = to.length ? { to } : {};
    const kind = row.dataset.kind;
    if (kind === 'claim') return { claim: get('claim'), where: get('where'), ...(get('rests_on') ? { rests_on: numbers(get('rests_on')) } : {}), ...(row.dataset.central ? { central: spine.indexOf(row) + 1 } : {}), ...arrows };
    if (kind === 'cites') return { cites: get('cites'), ...(get('for') ? { for: get('for') } : {}), ...arrows };
    if (kind === 'calc') return { calc: get('calc'), ...(get('why') ? { why: get('why') } : {}), ...(get('paper') ? { paper: get('paper') } : {}), ...(get('error') ? { error: get('error') } : {}), ...arrows };
    if (kind === 'fails') return { fails: `${category?.id}.${current?.id}`, because: numbers(get('because')), ...arrows };
    return { so: get('so'), ...arrows };
  });
}

/**
 * Names each step (C1, P2, F3...), offers on each only the arrows its role
 * allows, and redraws the map. `arrows` false keeps the checkboxes as they
 * are (while typing).
 */
function refreshLogic(arrows = true) {
  const rows = [...document.querySelectorAll('#logic .logic-step')];
  const steps = draftSteps();
  // Each calculation line's value, computed as it is written, and where the
  // paper's version parts from it.
  const calc = calcRows(steps);
  rows.forEach((row, i) => {
    const out = row.querySelector('.calc-value');
    if (!out) return;
    const r = calc.byStep.get(i + 1);
    const problem = calc.problems.find((p) => p.startsWith(`logic ${i + 1}:`));
    out.classList.toggle('parts', Boolean(r?.parts));
    // Say how: a formula in a known shape is named and explained.
    const known = recognise(steps[i].calc ?? '');
    row.querySelector('.calc-known').textContent = known ? `≡ ${known.icon} ${known.label}: ${known.how}` : '';
    out.textContent = problem ? problem.replace(/^logic \d+: /, '')
      : r?.value === null || r?.value === undefined ? ''
        : `= ${Number(r.value.toPrecision(6))}${r.paper === null ? '' : r.parts ? `  ✗ the paper has ${Number(r.paper.toPrecision(6))}: this is where it parts` : '  ✓ the paper agrees'}`;
  });
  rows.forEach((row, i) => {
    row.querySelector('.step-name').textContent = `${LETTER[row.dataset.kind]}${i + 1}${steps[i].central ? ` · central ${steps[i].central}` : ''}`;
    row.classList.toggle('is-selected', selectedStep === String(i + 1));
    if (!arrows) return;
    const box = clear(row.querySelector('.arrows'));
    delete row.dataset.preset;
    const allowed = targetsFor(steps, i);
    const chosen = new Set(steps[i].to ?? []);
    const word = row.dataset.kind === 'fails' ? 'Breaks' : 'Points to';
    if (!allowed.length) return box.append(h('p', { class: 'hint' }, row.dataset.kind === 'fails' ? 'Add the claim it breaks.' : 'Nothing to point to yet.'));
    box.append(h('p', { class: 'hint' }, `${word} (optional):`), h('div', { class: 'row' }, allowed.map((n) => h('label', null,
      h('input', { type: row.dataset.kind === 'fails' ? 'radio' : 'checkbox', name: `to-${i}`, value: String(n), checked: chosen.has(n) }),
      ` ${LETTER[rows[n - 1].dataset.kind]}${n}`))));
  });
  if (selectedStep && !selectedStep.startsWith('E') && Number(selectedStep) > steps.length) selectedStep = null;
  $('#logic-start').hidden = steps.length > 0;
  const box = clear($('#logic-map'));
  if (steps.length) {
    box.append(logicMap(steps, {
      failLabel: current?.label ?? 'Failure',
      selected: selectedStep,
      help: false,
      onSelect: (id) => {
        selectedStep = id;
        refreshLogic(false);
        $('#logic-actions').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      },
    }));
  }
  renderActions(steps);
}

function collectLogic(problems) {
  const steps = draftSteps();
  if (!steps.length) return undefined;
  const long = steps.flatMap((s) => [s.claim, s.so, s.for]).filter((t) => t && t.split(/\s+/).length > 30);
  if (long.length) problems.push('Logic steps are at most 30 words each.');
  if (!steps.some((s) => 'claim' in s) || !steps.some((s) => 'fails' in s)) problems.push('A logic tree needs at least a claim and the step where it fails.');
  return steps;
}

function collect() {
  const problems = [];
  const doi = normalizeDoi($('#doi').value);
  if (!doi) problems.push('Enter the DOI of the paper.');
  const title = $('#title').value.trim();
  if (title.length < 3) problems.push('Enter the title.');
  const authors = $('#authors').value.split('\n').map((a) => a.trim()).filter(Boolean);
  const year = Number($('#year').value) || undefined;
  const journal = $('#journal').value.trim() || undefined;
  const field = $('#field').value;
  if (!field) problems.push('Choose the field.');
  if (!current) problems.push('Choose what is wrong.');
  const scopeKind = $('#scope').value;
  const scopeRef = $('#scope-ref').value.trim();
  if (scopeKind !== 'whole-paper' && !scopeRef) problems.push('Say which claim, figure, table or dataset.');
  const summary = $('#summary').value.trim();
  if (summary.length < 20 || summary.length > tax.summaryMax) problems.push(`The summary must be 20-${tax.summaryMax} characters.`);
  // With the sealed register, the steward knows who proposed from the login,
  // and the flag file names nobody.
  const pseudonym = tax.sealedRegister ? null : $('#pseudonym').value.trim();
  if (!tax.sealedRegister && !/^[a-z0-9][a-z0-9-]{2,31}$/.test(pseudonym)) problems.push('Enter your pseudonym.');
  const design = $('#design').value || undefined;

  const evidence = [];
  if (current) {
    const alternatives = [];
    current.evidence.forEach((item, i) => {
      const text = $(`#ev-text-${i}`)?.value.trim() ?? '';
      const urls = ($(`#ev-urls-${i}`)?.value ?? '').split('\n').map((u) => u.trim()).filter(Boolean);
      const files = ($(`#ev-files-${i}`)?.value ?? '').split(',').map((f) => f.trim()).filter(Boolean);
      const alt = /^Or\b/.test(item) || /^Or\b/.test(current.evidence[i + 1] ?? '');
      if (alt) alternatives.push(Boolean(text));
      if (!text) {
        if (!alt) problems.push(`Evidence item ${i + 1} needs an answer.`);
        return;
      }
      for (const u of urls) if (!/^https?:\/\/\S+$/.test(u)) problems.push(`"${u}" is not an http(s) link.`);
      for (const f of files) if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(f)) problems.push(`"${f}" is not a plain file name.`);
      const quote = $(`#ev-quote-${i}`)?.value.trim() ?? '';
      const page = $(`#ev-page-${i}`)?.value.trim() ?? '';
      if ((quote || files.some((f) => /\.(png|jpe?g|pdf)$/i.test(f))) && !page) problems.push(`Evidence item ${i + 1}: say where in the paper the excerpt comes from.`);
      evidence.push({ item: i + 1, round: 1, text, ...(urls.length ? { urls } : {}), ...(files.length ? { files } : {}), ...(quote ? { quote } : {}), ...(page ? { page } : {}) });
    });
    if (alternatives.length && !alternatives.some(Boolean)) problems.push('Answer at least one of the alternative evidence items.');
    const quoted = evidence.reduce((n, e) => n + ((e.quote ?? '').match(/\S+/g) ?? []).length, 0);
    if (quoted > 300) problems.push(`The quotes add up to ${quoted} words; quote at most 300 words of the paper.`);
  }

  const flag = {
    doi: doi ?? '',
    category: category?.id,
    type: current?.id,
    taxonomy_version: tax.version,
    field,
    design,
    title,
    authors,
    year,
    journal,
    scope: scopeKind === 'whole-paper' ? { kind: scopeKind } : { kind: scopeKind, ref: scopeRef },
    summary,
    evidence,
    logic: collectLogic(problems),
    proposer: pseudonym ?? undefined,
    status: 'proposed',
    request: pseudonym ? { trigger: 'proposal', by: pseudonym } : { trigger: 'proposal' },
    rounds: [],
  };
  return { flag, problems };
}

function update() {
  const count = $('#summary').value.trim().length;
  $('#summary-count').textContent = `${count} of at most ${tax.summaryMax} characters`;
  const ref = $('#scope').value;
  $('#scope-ref-box').hidden = ref === 'whole-paper';
  $('#scope-ref-label').textContent = { claim: 'Quote the claim', figure: 'Which figure (e.g. Figure 3B)', table: 'Which table', dataset: 'Which dataset' }[ref] ?? '';

  const { flag, problems } = collect();
  const box = clear($('#problems'));
  if (problems.length) {
    box.appendChild(h('ul', { class: 'notice' }, problems.map((p) => h('li', null, p))));
    $('#output').hidden = true;
    return;
  }
  const slug = doiSlug(flag.doi);
  const path = `flags/${slug}/${flag.category}.${flag.type}.yaml`;
  const yaml = toYaml(flag) + '\n';
  $('#out-path').textContent = path;
  $('#out-evidence').textContent = `flags/${slug}/evidence/${flag.category}.${flag.type}/`;
  $('#out-yaml').textContent = yaml;
  const forge = $('#open-forge');
  if (tax.newFileUrl) {
    const url = new URL(tax.newFileUrl);
    url.searchParams.set('filename', path);
    url.searchParams.set('value', yaml);
    forge.href = url.href;
    forge.hidden = false;
  } else {
    forge.hidden = true;
  }
  $('#output').hidden = false;
  $('#output').dataset.yaml = yaml;
  $('#output').dataset.path = path;
}

async function init() {
  tax = await loadTaxonomy();
  $('#pseudonym-box').hidden = Boolean(tax.sealedRegister);
  const field = $('#field');
  field.appendChild(h('option', { value: '' }, 'Choose a field'));
  for (const d of tax.domains) {
    field.appendChild(h('optgroup', { label: d.label }, d.fields.map((f) => h('option', { value: f }, f))));
  }
  renderCategories();
  renderEvidence();
  $('#lookup').addEventListener('click', lookup);
  $('#builder').addEventListener('input', update);
  $('#builder').addEventListener('change', update);
  $('#logic-help').replaceWith(logicHelp());
  for (const b of document.querySelectorAll('[data-step]')) b.addEventListener('click', () => addStep(b.dataset.step));
  $('#copy-yaml').addEventListener('click', () => navigator.clipboard.writeText($('#output').dataset.yaml));
  $('#download-yaml').addEventListener('click', () => download($('#output').dataset.path.split('/').pop(), $('#output').dataset.yaml, 'text/yaml'));
  prefill();
  update();
}

/**
 * Starts a proposal from a link, e.g. a replication candidate:
 * ?doi=...&type=category.type&links=one per line&from=flora
 */
function prefill() {
  const params = new URLSearchParams(location.search);
  const doi = normalizeDoi(params.get('doi') ?? '');
  const [cat, type] = (params.get('type') ?? '').split('.');
  category = tax.categories.find((c) => c.id === cat) ?? null;
  current = category?.types.find((t) => t.id === type) ?? null;
  if (category) {
    renderCategories();
    renderTypes();
    renderEvidence();
  }
  const links = (params.get('links') ?? '').split('\n').map((s) => s.trim()).filter((s) => /^https:\/\//.test(s));
  if (current && links.length) $('#ev-urls-0').value = links.join('\n');
  if (params.get('from') === 'flora') {
    $('#builder').before(h('p', { class: 'notice' }, 'Started from a replication record in FORRT\'s FLoRA (CC BY 4.0). Check each replication yourself: is it independent, adequately powered and faithful to the original method? Say so in the evidence. FLoRA lists them; it does not judge them.'));
  }
  if (doi) {
    $('#doi').value = doi;
    lookup();
  }
}

init();
