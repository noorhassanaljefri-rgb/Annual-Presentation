/* =====================================================================
   CHARTS — ECharts builders. Everything is computed from window.REPORT.
   ===================================================================== */
(function () {
  'use strict';
  const R = window.REPORT, M = R.months, LM = R.lastMonth;
  const f = (n, d = 0) => n == null ? 'غير متوفر' : Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const sum = (a, i = 0, j = a.length) => a.slice(i, j).reduce((s, v) => s + (v || 0), 0);
  const cum = a => { let t = 0; return a.map(v => v == null ? null : (t += v)); };
  const firstPrevRev = R.revenue.prevActual.findIndex(v => v != null); // 3 = April
  const PER = {
    all: { a: 0, b: LM, show: 12, lab: String(R.year), span: '', note: 'بيانات ديسمبر ' + R.year + ' لم تكتمل بعد' },
    h1: { a: 0, b: 6, show: 6, lab: 'النصف الأول', span: 'النصف الأول', note: 'النصف الأول من ' + R.year },
    h2: { a: 6, b: LM, show: LM, lab: 'النصف الثاني', span: 'النصف الثاني', note: 'بيانات ديسمبر ' + R.year + ' لم تكتمل بعد' }
  };
  const rng = (a, b) => M[a] + ' إلى ' + M[b - 1];
  const par = l => l ? ` (${l})` : '';
  /* label for the revenue comparison window (2025 revenue starts in April) */
  const rlab = per => { const p = PER[per], ra = Math.max(p.a, firstPrevRev); return ra === p.a ? p.span : per === 'all' ? 'من ' + M[ra] : rng(ra, p.b); };
  const S = { per: 'all', rmode: 'm', vmode: 'm', rvm: 't', nmode: 'n', fb: -1 };

  const C = { g: '#d1a743', g2: '#a77b35', gr: '#9a948b', gr2: '#5b564f', red: '#e2574c', ink: '#f3ece1', mut: '#a59c8e', line: '#2a2621', green: '#9fd49a' };
  const FONT = '"IBM Plex Sans Arabic",Tahoma,sans-serif';
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const TT = { trigger: 'axis', confine: true, backgroundColor: '#16130ff2', borderColor: C.g2, borderWidth: 1, padding: [10, 14], textStyle: { color: C.ink, fontFamily: FONT, fontSize: 13 }, extraCssText: 'direction:rtl;text-align:right;border-radius:12px;box-shadow:0 10px 30px #000a', axisPointer: { type: 'shadow', shadowStyle: { color: '#d1a74314' } } };
  const AX = { axisLine: { lineStyle: { color: C.line } }, axisTick: { show: false }, axisLabel: { color: C.mut, fontFamily: FONT, fontSize: 12 }, splitLine: { lineStyle: { color: '#201d19' } } };
  const LEG = { top: 0, right: 0, textStyle: { color: C.ink, fontFamily: FONT, fontSize: 13 }, itemWidth: 14, itemHeight: 10, icon: 'roundRect' };
  const short = v => v >= 1e6 ? (v / 1e6).toFixed(v % 1e6 ? 2 : 0) + 'M' : v >= 1e3 ? Math.round(v / 1e3) + 'K' : v;
  const ANIM = { animationDuration: reduce ? 0 : 1400, animationEasing: 'cubicOut', animationDurationUpdate: reduce ? 0 : 700 };
  const dot = c => `<span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${c};margin-inline-end:6px"></span>`;
  const row = (c, n, v) => `<div style="display:flex;justify-content:space-between;gap:18px"><span>${dot(c)}${n}</span><b style="font-family:Alexandria">${v}</b></div>`;
  const pct = (v, d = 1) => `<bdi dir="ltr">${v >= 0 ? '+' : ''}${(v * 100).toFixed(d)}%</bdi>`;
  const narrow = () => innerWidth < 700;
  const gold = () => new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: '#e6c36a' }, { offset: 1, color: C.g2 }]);
  const NA = { symbol: 'roundRect', symbolSize: [70, 22], label: { color: '#140f06', fontFamily: FONT, fontSize: 11 }, itemStyle: { color: '#d9c9a8' } };

  const B = {};
  /* ridership — clustered columns (as in the half-year deck) */
  B['c-ride'] = () => {
    const { a, show } = PER[S.per]; let p = R.ridership.prev.slice(a, show), c = R.ridership.curr.slice(a, show);
    if (S.rmode === 'c') { p = cum(p); c = cum(c); }
    return { ...ANIM, legend: { ...LEG, data: ['الاركاب 2026', 'الاركاب 2025'] }, grid: { left: 8, right: 8, top: 44, bottom: 8, containLabel: true },
      tooltip: { ...TT, formatter: q => { const v5 = q.find(x => x.seriesName.includes('2025'))?.value, v6 = q.find(x => x.seriesName.includes('2026'))?.value;
        return `<b>${q[0].name}${S.rmode === 'c' ? ' (تراكمي)' : ''}</b>` + row(C.g, '2026', f(v6)) + row(C.gr, '2025', f(v5)) + (v5 && v6 ? row('transparent', 'التغير', pct(v6 / v5 - 1)) : ''); } },
      xAxis: { type: 'category', data: M.slice(a, show), ...AX }, yAxis: { type: 'value', ...AX, axisLabel: { ...AX.axisLabel, formatter: short } },
      series: [{ name: 'الاركاب 2025', type: 'bar', data: p, itemStyle: { color: C.gr, borderRadius: [5, 5, 0, 0] }, barGap: '12%', barMaxWidth: 26, emphasis: { focus: 'series' } },
        { name: 'الاركاب 2026', type: 'bar', data: c, itemStyle: { color: gold(), borderRadius: [5, 5, 0, 0] }, barMaxWidth: 26, emphasis: { focus: 'series' },
          markPoint: show === 12 ? { ...NA, symbolOffset: [0, -18], data: [{ coord: [11, S.rmode === 'c' ? cum(R.ridership.prev)[11] : R.ridership.prev[11]], value: 'غير متوفر' }] } : undefined }] };
  };
  /* violations — two lines (as in the deck) */
  B['c-vio'] = () => {
    const { a, show } = PER[S.per]; let p = R.violations.prev.slice(a, show), c = R.violations.curr.slice(a, show);
    if (S.vmode === 'c') { p = cum(p); c = cum(c); }
    return { ...ANIM, legend: { ...LEG, data: ['قيمة المخالفات 2026', 'قيمة المخالفات 2025'] }, grid: { left: 8, right: 8, top: 44, bottom: 8, containLabel: true },
      tooltip: { ...TT, axisPointer: { type: 'line', lineStyle: { color: C.g2 } }, formatter: q => { const v5 = q.find(x => x.seriesName.includes('2025'))?.value, v6 = q.find(x => x.seriesName.includes('2026'))?.value;
        return `<b>${q[0].name}${S.vmode === 'c' ? ' (تراكمي)' : ''}</b>` + row(C.g, '2026', f(v6) + ' ريال') + row(C.gr, '2025', f(v5) + ' ريال') + (q[0].name === M[11] ? '<div style="color:#d9c9a8;font-size:12px;margin-top:4px">ديسمبر 2026 لم يكتمل بعد</div>' : ''); } },
      xAxis: { type: 'category', data: M.slice(a, show), boundaryGap: false, ...AX }, yAxis: { type: 'value', ...AX, axisLabel: { ...AX.axisLabel, formatter: short } },
      series: [{ name: 'قيمة المخالفات 2025', type: 'line', data: p, smooth: .25, symbol: 'circle', symbolSize: 7, lineStyle: { width: 2.5, color: C.gr }, itemStyle: { color: C.gr }, areaStyle: { color: '#9a948b14' }, emphasis: { focus: 'series' } },
        { name: 'قيمة المخالفات 2026', type: 'line', data: c, smooth: .25, symbol: 'circle', symbolSize: 8, lineStyle: { width: 3.5, color: C.g }, itemStyle: { color: C.g }, areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: '#d1a74355' }, { offset: 1, color: '#d1a74300' }]) }, emphasis: { focus: 'series' } }] };
  };
  /* revenue — columns + achievement line on second axis (as in the deck); optional 2025 comparison */
  B['c-rev'] = () => {
    const { a, show } = PER[S.per], m = M.slice(a, show), V = R.revenue;
    const ac = V.actual.slice(a, show), tg = V.target.slice(a, show), r = ac.map((v, i) => v == null ? null : +(v / tg[i] * 100).toFixed(1));
    const a5 = V.prevActual.slice(a, show), t5 = V.prevTarget.slice(a, show), r5 = a5.map((v, i) => v == null ? null : +(v / t5[i] * 100).toFixed(1));
    const lab = { show: !narrow(), position: 'top', color: C.ink, fontFamily: 'Alexandria', fontSize: 11, fontWeight: 600, formatter: p => p.value == null ? '' : Math.round(p.value) + '٪' };
    const na = '<span style="color:#d9c9a8">غير متوفر</span>';
    const tip = q => { const i = q[0].dataIndex, A = ac[i], T = tg[i], P = a5[i], Q = t5[i];
      let h = `<b>${q[0].name}</b>` + row(C.g, 'الإيراد الفعلي 2026', A == null ? na : f(A, 2)) + row(C.gr, 'المستهدف 2026', T == null ? na : f(T)) + row(C.red, 'نسبة التحقق 2026', A == null ? na : (A / T * 100).toFixed(1) + '٪');
      if (S.rvm === 'c') h += '<div style="height:6px"></div>' + row('#7a746c', 'الإيراد الفعلي 2025', P == null ? na : f(P)) + row('#cfc6b8', 'نسبة التحقق 2025', P == null ? na : (P / Q * 100).toFixed(1) + '٪') + (A != null && P != null ? row('transparent', 'نمو الإيراد', pct(A / P - 1)) : '');
      else if (A != null) h += row('transparent', 'الفرق', `<bdi dir="ltr" style="color:${A >= T ? C.green : C.red}">${A >= T ? '+' : ''}${f(A - T, 2)}</bdi>`);
      return h; };
    const base = { ...ANIM, grid: { left: 8, right: 8, top: 56, bottom: 8, containLabel: true }, tooltip: { ...TT, formatter: tip }, xAxis: { type: 'category', data: m, ...AX },
      yAxis: [{ type: 'value', ...AX, min: S.rvm === 'c' ? 800000 : 1000000, axisLabel: { ...AX.axisLabel, formatter: short } }, { type: 'value', ...AX, splitLine: { show: false }, min: S.rvm === 'c' ? 40 : 60, max: 120, axisLabel: { ...AX.axisLabel, formatter: '{value}٪' } }] };
    const line = (n, d, c, dash, l) => ({ name: n, type: 'line', yAxisIndex: 1, data: d, symbol: 'circle', symbolSize: 8, lineStyle: { width: dash ? 2.5 : 3, color: c, type: dash ? 'dashed' : 'solid' }, itemStyle: { color: c }, label: l, z: 5 });
    const mk = { silent: true, symbol: 'none', lineStyle: { color: '#f3ece155', type: 'dashed' }, label: { color: C.mut, fontFamily: FONT, formatter: 'المستهدف 100٪', position: 'insideStartTop' }, data: [{ yAxis: 100 }] };
    if (S.rvm === 'c') return { ...base, legend: { ...LEG, data: ['الإيراد الفعلي 2026', 'الإيراد الفعلي 2025', 'نسبة التحقق 2026', 'نسبة التحقق 2025'] },
      series: [{ name: 'الإيراد الفعلي 2025', type: 'bar', data: a5, barMaxWidth: 26, barGap: '12%', itemStyle: { color: C.gr, borderRadius: [5, 5, 0, 0] } },
        { name: 'الإيراد الفعلي 2026', type: 'bar', data: ac, barMaxWidth: 26, itemStyle: { color: gold(), borderRadius: [5, 5, 0, 0] } },
        { ...line('نسبة التحقق 2026', r, C.red, false, lab), markLine: mk }, line('نسبة التحقق 2025', r5, '#cfc6b8', true, { ...lab, color: '#e8dfd0', backgroundColor: '#0a0908d9', padding: [2, 5], borderRadius: 4 })] };
    return { ...base, legend: { ...LEG, data: ['عدد الايراد الفعلي', 'عدد الايراد المستهدف', 'نسبة التحقق'] },
      series: [{ name: 'عدد الايراد الفعلي', type: 'bar', data: ac, barMaxWidth: 30, itemStyle: { color: gold(), borderRadius: [5, 5, 0, 0] } },
        { name: 'عدد الايراد المستهدف', type: 'bar', data: tg, barMaxWidth: 30, itemStyle: { color: C.gr, borderRadius: [5, 5, 0, 0] } },
        { ...line('نسبة التحقق', r, C.red, false, lab), markLine: mk, markPoint: show === 12 ? { ...NA, data: [{ coord: [11, 100], value: 'غير متوفر' }] } : undefined }] };
  };
  /* annual comparison — three panels */
  B['c-ann'] = () => {
    const { a, b, span: lab } = PER[S.per], ra = Math.max(a, firstPrevRev), nar = innerWidth < 760, full = S.per === 'all';
    const P = [{ t: 'إجمالي الركاب', u: ' راكب', c: [`2025${par(lab)}`, `2026${par(lab)}`], v: [sum(R.ridership.prev, a, b), sum(R.ridership.curr, a, b)] },
      { t: 'الإيراد الفعلي (ريال)', u: ' ريال', c: [`2025${par(rlab(S.per))}`, `2026${par(rlab(S.per))}`], v: [sum(R.revenue.prevActual, ra, b), sum(R.revenue.actual, ra, b)] },
      { t: 'قيمة المخالفات (ريال)', u: ' ريال', c: [`2025${par(lab)}`, `2026${par(lab)}`], v: [sum(R.violations.prev, a, b), sum(R.violations.curr, a, b)] }];
    if (full) { P[0].c.unshift('2025 السنة كاملة'); P[0].v.unshift(sum(R.ridership.prev)); P[1].c.unshift('2025 كاملة (من ' + M[firstPrevRev] + ')'); P[1].v.unshift(sum(R.revenue.prevActual)); P[2].c.unshift('2025 السنة كاملة'); P[2].v.unshift(sum(R.violations.prev)); }
    const col = c => c.startsWith('2026') ? C.g : /كاملة/.test(c) ? C.gr2 : C.gr;
    const box = i => nar ? { left: '2%', width: '96%', top: (i * 33.3 + 5) + '%', height: '24%' } : { left: (68 - i * 33) + '%', width: '30%', top: 40, bottom: 6 };
    return { ...ANIM, title: P.map((x, i) => ({ text: x.t, left: nar ? 'center' : (83 - i * 33) + '%', top: nar ? (i * 33.3) + '%' : 0, textAlign: 'center', textStyle: { color: C.ink, fontFamily: FONT, fontSize: 14, fontWeight: 500 } })),
      tooltip: { ...TT, trigger: 'item', formatter: p => `<b>${p.name}</b><br>${f(p.value)}${P[p.seriesIndex].u}` },
      grid: P.map((x, i) => ({ ...box(i), containLabel: true })), xAxis: P.map((x, i) => ({ type: 'value', gridIndex: i, show: false, inverse: true, max: m => m.max * 1.4 })),
      yAxis: P.map((x, i) => ({ type: 'category', gridIndex: i, data: x.c, ...AX, position: 'right', inverse: true, axisLabel: { ...AX.axisLabel, fontSize: 11 } })),
      series: P.map((x, i) => ({ type: 'bar', xAxisIndex: i, yAxisIndex: i, data: x.v.map((v, j) => ({ value: v, itemStyle: { color: col(x.c[j]) } })), barMaxWidth: 24, itemStyle: { borderRadius: [5, 0, 0, 5] }, label: { show: true, position: 'left', color: C.ink, fontFamily: 'Alexandria', fontSize: 12, formatter: p => f(p.value) } })) };
  };
  /* fleet donut & trips */
  B['c-fleet'] = () => ({ ...ANIM, tooltip: { ...TT, trigger: 'item', formatter: p => `<b>${p.name}</b><br>${p.value} حافلة · ${p.percent}٪` }, legend: { ...LEG, top: 'bottom', right: 'center' },
    series: [{ type: 'pie', radius: ['48%', '74%'], center: ['50%', '45%'], padAngle: 2, itemStyle: { borderRadius: 6 }, label: { color: C.ink, fontFamily: 'Alexandria', formatter: '{b}\n{c}' },
      data: R.fleet.map((x, i) => ({ name: x[0], value: x[1], itemStyle: { color: [C.g, C.gr, C.gr2][i] || C.gr2 } })) }],
    graphic: { type: 'text', left: 'center', top: '39%', style: { text: sum(R.fleet.map(x => x[1])) + '\nحافلة', fill: C.ink, font: '600 20px Alexandria', textAlign: 'center' } } });
  B['c-trips'] = () => ({ ...ANIM, tooltip: { ...TT, trigger: 'item', formatter: p => `<b>${p.name}</b><br>${f(p.value)}` }, grid: { left: 30, right: 8, top: 10, bottom: 10, containLabel: true },
    xAxis: { type: 'value', show: false, inverse: true, max: x => x.max * 1.3 }, yAxis: { type: 'category', data: ['الرحلات المنفذة', 'الدورات المنفذة'], ...AX, position: 'right', inverse: true, axisLabel: { ...AX.axisLabel, fontSize: 13, color: C.ink } },
    series: [{ type: 'bar', data: [{ value: R.network.trips, itemStyle: { color: C.g } }, { value: R.network.cycles, itemStyle: { color: C.gr } }], barMaxWidth: 44, itemStyle: { borderRadius: [6, 0, 0, 6] }, label: { show: true, position: 'left', color: C.ink, fontFamily: 'Alexandria', fontSize: 14, formatter: p => f(p.value) } }] });
  /* nationalities */
  const NT = sum(R.nationalities.map(n => n[1]));
  B['c-nat'] = () => ({ ...ANIM, tooltip: { ...TT, trigger: 'item', formatter: p => { const n = R.nationalities[p.dataIndex]; return `<b>${n[0]}</b><br>${n[1]} سائق · ${(n[1] / NT * 100).toFixed(1)}٪`; } }, grid: { left: 40, right: 8, top: 6, bottom: 6, containLabel: true },
    xAxis: { type: 'value', show: false, inverse: true, max: x => x.max * 1.2 }, yAxis: { type: 'category', position: 'right', inverse: true, data: R.nationalities.map(n => n[0]), ...AX, axisLabel: { ...AX.axisLabel, color: C.ink } },
    series: [{ type: 'bar', data: R.nationalities.map((n, i) => ({ value: S.nmode === 'n' ? n[1] : +(n[1] / NT * 100).toFixed(1), itemStyle: { color: i < 3 ? C.g : C.gr } })), barMaxWidth: 20, itemStyle: { borderRadius: [5, 0, 0, 5] }, label: { show: true, position: 'left', color: C.ink, fontFamily: 'Alexandria', fontSize: 12, formatter: p => S.nmode === 'n' ? p.value : p.value + '٪' } }] });
  /* facilities */
  const FA = R.facilities, SVC = [C.g, '#b8913d', C.gr, '#7a746c', C.gr2];
  B['c-fac'] = () => {
    const d = FA.services.map(s => S.fb < 0 ? [sum(s[2].map(x => x[0])), sum(s[2].map(x => x[1]))] : s[2][S.fb]);
    const tot = sum(d.map(x => x[1])); document.getElementById('fac-t').textContent = `اجمالي الإيرادات: ${f(tot)} ريال`;
    return { ...ANIM, tooltip: { ...TT, trigger: 'item', formatter: p => { const [c, v] = d[p.dataIndex], s = FA.services[p.dataIndex]; return `<b>${s[0]}</b>` + row(SVC[p.dataIndex], 'العدد', f(c) + ' ' + s[1]) + row('transparent', 'المبلغ', f(v) + ' ريال') + row('transparent', 'الحصة', tot ? (v / tot * 100).toFixed(1) + '٪' : '—'); } },
      grid: { left: 70, right: 8, top: 6, bottom: 6, containLabel: true }, xAxis: { type: 'value', show: false, inverse: true, max: x => Math.max(x.max, 1) * 1.25 },
      yAxis: { type: 'category', position: 'right', inverse: true, data: FA.services.map(s => s[0]), ...AX, axisLabel: { ...AX.axisLabel, color: C.ink, fontSize: 13 } },
      series: [{ type: 'bar', data: d.map((x, i) => ({ value: x[1], itemStyle: { color: SVC[i] } })), barMaxWidth: 30, itemStyle: { borderRadius: [6, 0, 0, 6] }, label: { show: true, position: 'left', color: C.ink, fontFamily: 'Alexandria', fontSize: 12, formatter: p => f(p.value) } }] };
  };
  B['c-facb'] = () => ({ ...ANIM, legend: { ...LEG, type: 'scroll', top: 'bottom', right: 'center' },
    tooltip: { ...TT, formatter: q => { const b = FA.branches.indexOf(q[0].name); return `<b>${q[0].name}</b>` + q.map(x => row(x.color, x.seriesName, f(x.value))).join('') + row('transparent', 'الإجمالي', f(sum(FA.services.map(s => s[2][b][1]))) + ' ريال'); } },
    grid: { left: 16, right: 8, top: 8, bottom: 44, containLabel: true }, xAxis: { type: 'value', ...AX, inverse: true, axisLabel: { ...AX.axisLabel, formatter: short } },
    yAxis: { type: 'category', position: 'right', inverse: true, data: FA.branches, ...AX, axisLabel: { ...AX.axisLabel, color: C.ink, fontSize: 13 } },
    series: FA.services.map((s, i) => ({ name: s[0], type: 'bar', stack: 't', barMaxWidth: 34, data: s[2].map((b, j) => ({ value: b[1], itemStyle: { color: SVC[i], opacity: S.fb < 0 || S.fb === j ? 1 : .22 } })), emphasis: { focus: 'series' } })) });

  /* ---------- registry: lazy init when visible, redraw on filter ---------- */
  const charts = {};
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); make(e.target.id); } }), { rootMargin: '0px 0px -8% 0px' });
  function make(id) {
    if (!window.echarts || charts[id]) return; const el = document.getElementById(id);
    charts[id] = echarts.init(el, null, { renderer: 'canvas' }); draw(id);
    new ResizeObserver(() => charts[id].resize()).observe(el);
    if (HOOKS[id]) HOOKS[id](charts[id]);
  }
  function draw(id) { if (charts[id] && B[id]) charts[id].setOption(B[id](), { notMerge: false, replaceMerge: ['series', 'xAxis', 'yAxis', 'grid', 'title'] }); }
  const HOOKS = {};
  window.CHARTS = { B, S, PER, f, sum, cum, pct, rng, par, rlab, firstPrevRev, draw, charts, HOOKS, C, TT, ANIM, FONT,
    observe: ids => ids.forEach(id => { const el = document.getElementById(id); if (el) io.observe(el); }),
    redraw: (...ids) => ids.forEach(draw) };
})();
