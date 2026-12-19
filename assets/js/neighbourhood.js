// A paper's neighbourhood, drawn on its page: the flagged work it builds
// on (left), its replication and reproduction reports (right), and the
// papers citing it, by year, before and after its first notice (below).

const NS = 'http://www.w3.org/2000/svg';
function s(tag, attrs = {}, ...children) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) el.setAttribute(k, String(v));
  for (const c of children.flat()) if (c !== null && c !== undefined) el.append(typeof c === 'string' ? document.createTextNode(c) : c);
  return el;
}
const short = (id) => id.replace(/^doi:/, '').replace(/^https?:\/\//, '').slice(0, 26);

/**
 * @param builds ids of flagged papers this paper cites
 * @param reports [{href, label, kind: 'failed'|'holds'|'other'}]
 * @param years [[year, before, after], ...]
 * @param notice the first notice's date, or null
 */
export function neighbourhood({ builds = [], reports = [], years = [], notice = null }) {
  if (!builds.length && !reports.length && !years.length) return null;
  const W = 560, H = years.length ? 330 : 220, cx = 280, cy = 100;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'What this paper builds on, its replications, and the papers citing it' });
  const column = (items, x, side, title) => {
    const shown = items.slice(0, 5);
    if (!shown.length) return;
    svg.append(s('text', { x, y: 14, 'text-anchor': side === 'left' ? 'start' : 'end', class: 'label' }, title));
    shown.forEach((it, i) => {
      const y = 36 + i * (160 / Math.max(shown.length, 1));
      const nx = side === 'left' ? x + 8 : x - 8;
      svg.append(s('line', { class: 'edge', x1: nx, y1: y, x2: cx, y2: cy }));
      const a = s('a', { href: it.href }, s('circle', { class: `node ${it.kind}`, cx: nx, cy: y, r: 7 }, s('title', {}, it.title)),
        s('text', { x: side === 'left' ? nx + 12 : nx - 12, y: y + 4, 'text-anchor': side === 'left' ? 'start' : 'end' }, it.text));
      svg.append(a);
    });
    if (items.length > 5) svg.append(s('text', { x, y: 212, 'text-anchor': side === 'left' ? 'start' : 'end', class: 'label' }, `and ${items.length - 5} more`));
  };
  column(builds.map((id) => ({ href: `paper.html?id=${encodeURIComponent(id)}`, kind: 'flagged', title: `Flagged work this paper cites: ${id}`, text: short(id) })), 8, 'left', 'Flagged work it cites');
  column(reports.map((r) => ({ href: r.href, kind: r.kind, title: r.label, text: r.text })), W - 8, 'right', 'Replications and reproductions');
  svg.append(s('circle', { class: 'node centre', cx, cy, r: 20 }), s('text', { x: cx, y: cy + 38, 'text-anchor': 'middle' }, 'This paper'));
  if (years.length) {
    const top = 240, base = H - 26, left = 40, right = W - 12;
    const y0 = years[0][0], y1 = years.at(-1)[0];
    const span = y1 - y0 + 1;
    const band = (right - left) / span;
    const bar = Math.max(1, Math.min(14, band - 2));
    const max = Math.max(...years.map(([, b, a]) => b + a), 1);
    const noticeYear = notice ? Number(notice.slice(0, 4)) : null;
    svg.append(s('text', { x: left, y: top - 26, class: 'label' }, 'Papers citing it, by year'),
      s('line', { class: 'edge', x1: cx, y1: cy + 44, x2: cx, y2: top - 26 }));
    for (const [y, before, after] of years) {
      const x = left + (y - y0) * band + (band - bar) / 2;
      const hb = ((base - top) * before) / max;
      const ha = ((base - top) * after) / max;
      if (before) svg.append(s('rect', { x, y: base - hb, width: bar, height: hb, rx: Math.min(2, bar / 2), class: 'series-1' }, s('title', {}, `${y}: ${before} citing paper${before === 1 ? '' : 's'} before the notice`)));
      if (after) svg.append(s('rect', { x, y: base - hb - ha - (before ? 2 : 0), width: bar, height: ha, rx: Math.min(2, bar / 2), class: 'series-2' }, s('title', {}, `${y}: ${after} citing paper${after === 1 ? '' : 's'} after the notice`)));
    }
    svg.append(s('line', { class: 'grid', x1: left, x2: right, y1: base, y2: base }),
      s('text', { x: left, y: base + 16, class: 'label' }, String(y0)), s('text', { x: right, y: base + 16, class: 'label', 'text-anchor': 'end' }, String(y1)));
    if (noticeYear && noticeYear >= y0 && noticeYear <= y1) {
      const nx = left + (noticeYear - y0 + 0.5) * band;
      svg.append(s('line', { class: 'reference', x1: nx, x2: nx, y1: top - 20, y2: base }), s('text', { x: nx + 4, y: top - 10, class: 'label' }, 'notice'));
    }
  }
  const fig = document.createElement('figure');
  fig.className = 'chart neighbourhood';
  fig.append(svg);
  if (years.length) {
    const cap = document.createElement('figcaption');
    cap.innerHTML = '<span class="key"><span class="swatch series-1"></span>Cited before the notice</span> <span class="key"><span class="swatch series-2"></span>After it</span>';
    fig.append(cap);
  }
  return fig;
}
