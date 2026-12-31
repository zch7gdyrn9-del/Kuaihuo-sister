/* 手写 SVG 图表:环形图、月度柱状图。无第三方依赖。 */
(function (G) {
  'use strict';

  function donut(items, total, size) {
    size = size || 188;
    const r = 70, sw = 22, c = size / 2, circ = 2 * Math.PI * r;
    if (!total) return `<svg viewBox="0 0 ${size} ${size}" class="donut"><circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="var(--grid)" stroke-width="${sw}"/></svg>`;
    let acc = 0, segs = '';
    const gap = items.length > 1 ? 2 : 0;
    for (const it of items) {
      const frac = it.value / total, len = Math.max(0, frac * circ - gap);
      segs += `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${it.color}" stroke-width="${sw}" stroke-dasharray="${len} ${circ - len}" stroke-dashoffset="${-acc * circ}" transform="rotate(-90 ${c} ${c})" data-cat="${it.id}"><title>${it.id} ${Math.round(frac * 100)}%</title></circle>`;
      acc += frac;
    }
    return `<svg viewBox="0 0 ${size} ${size}" class="donut" role="img" aria-label="支出分类占比">${segs}</svg>`;
  }

  // 12 个月收入/支出柱状图,点击选择月份
  function bars(months, sel, fmtShort, wide) {
    const W = wide ? 700 : 340, H = wide ? 200 : 168, pl = 6, pr = 6, pt = 14, pb = 24;
    const max = Math.max(1, ...months.map(m => Math.max(m.in, m.out)));
    const nice = Math.pow(10, Math.floor(Math.log10(max))), top = Math.ceil(max / nice) * nice;
    const iw = W - pl - pr, ih = H - pt - pb, step = iw / months.length, bw = Math.min(10, step * 0.32);
    let g = '';
    for (let i = 0; i <= 2; i++) {
      const y = pt + ih - (ih * i) / 2;
      g += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" class="gl"/>`;
    }
    months.forEach((m, i) => {
      const cx = pl + step * i + step / 2, on = m.key === sel;
      const h1 = (m.in / top) * ih, h2 = (m.out / top) * ih;
      const bar = (x, h, cls) => h > 0.5 ? `<path class="${cls}" d="M${x} ${pt + ih} v${-(Math.max(h, 2) - 3)} a3 3 0 0 1 3 -3 h${bw - 6} a3 3 0 0 1 3 3 v${Math.max(h, 2) - 3} z"/>` : '';
      g += `<g class="bm${on ? ' on' : ''}" data-month="${m.key}">
        <rect x="${cx - step / 2}" y="0" width="${step}" height="${H}" fill="transparent"/>
        ${on ? `<rect x="${cx - step / 2 + 1}" y="${pt - 6}" width="${step - 2}" height="${ih + 6}" rx="6" class="hl"/>` : ''}
        ${bar(cx - bw - 1, h1, 's1')}${bar(cx + 1, h2, 's2')}
        <text x="${cx}" y="${H - 7}" text-anchor="middle" class="ax${on ? ' axon' : ''}">${Number(m.key.slice(5))}</text>
        <title>${m.key}  收入 ${fmtShort(m.in)}  支出 ${fmtShort(m.out)}</title></g>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" class="bars" role="img" aria-label="月度收支">${g}</svg>`;
  }

  G.Charts = { donut, bars };
})(globalThis);
