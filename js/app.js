/* =====================================================================
   APP — fills the page from REPORT, wires navigation, filters, counters,
   scroll animations, chart interactions and the 3D scene.
   ===================================================================== */
(function () {
  'use strict';
  const R = window.REPORT, X = window.CHARTS, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const { f, sum, pct, rng, par, rlab, PER, S } = X, M = R.months, LM = R.lastMonth;
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const setNum = (el, v) => { const d = +el.dataset.d || 0; el.textContent = v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); };

  /* ---------- derived figures ---------- */
  const rd = R.ridership, rv = R.revenue, vi = R.violations, ra0 = X.firstPrevRev;
  const r25 = sum(rd.prev, 0, LM), r26 = sum(rd.curr, 0, LM), r25full = sum(rd.prev);
  const v25 = sum(vi.prev, 0, LM), v26 = sum(vi.curr, 0, LM);
  const zeroMonths = M.slice(0, LM).filter((m, i) => vi.curr[i] === 0);

  /* ---------- static text ---------- */
  // texts that follow the data, so an uploaded workbook keeps them true
  const vDrop = Math.round((1 - v26 / v25) * 100);
  $('#heroP').textContent = (r26 > r25full ? `سنة تجاوز فيها عدد الركاب حصيلة عام ${R.prevYear} كاملاً` : `سنة نما فيها عدد الركاب ${((r26 / r25 - 1) * 100).toFixed(1)}٪ عن ${R.prevYear}`) + (v26 < v25 ? `، وانخفضت فيها قيمة المخالفات ${vDrop}٪.` : '.');
  // if a workbook for another year was loaded, move the year labels written in the page
  if (R.year !== 2026) { const map = { '2027': String(R.year + 1), '2026': String(R.year), '2025': String(R.prevYear) };
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (/202[567]/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/202[567]/g, m => map[m]); }
  $('#org').textContent = R.org + ' · العرض السنوي'; $('#topyr').textContent = 'العرض السنوي ' + R.year; $('#yearTxt').textContent = 'لعام ' + R.year;
  $('#rideBig').dataset.to = r26;
  $('#rideH').textContent = `نمو ${((r26 / r25 - 1) * 100).toFixed(1)}٪ عن الفترة نفسها من ${R.prevYear}، بزيادة ${f(r26 - r25)} راكب`;
  $('#rideCmp').innerHTML = `<div><b>${f(r26)}</b>ركاب ${R.year}</div><div><b>${f(r25)}</b>ركاب ${R.prevYear} للفترة نفسها</div><div><b>${f(r25full)}</b>ركاب ${R.prevYear} للسنة كاملة</div>`;
  const act = sum(rv.actual, 0, LM), tgt = sum(rv.target, 0, LM);
  $('#revH').textContent = `${(act / 1e6).toFixed(2)} مليون ريال، أي ${(act / tgt * 100).toFixed(1)}٪ من المستهدف`;
  $('#vioH').textContent = `انخفاض قيمة المخالفات ${Math.abs((v26 / v25 - 1) * 100).toFixed(1)}٪`;
  $('#v25big').textContent = f(v25); $('#v26big').textContent = f(v26);
  $('#vioNote').textContent = `ريال في ${R.prevYear} مقابل ${R.year}، للفترة نفسها.`;
  const N = R.network, fleetN = sum(R.fleet.map(x => x[1]));
  $('#opsH').textContent = `${N.routes} مساراً و${N.stops} نقطة توقف على ${N.km} كيلومتراً`;
  $('#fleetCap').textContent = `${fleetN} حافلة جاهزة للتشغيل`; $('#fleetH').textContent = `الأسطول: ${fleetN} حافلة`;
  const cell = (n, u, t) => `<div class="cell rv"><div class="num"><span data-count data-to="${n}">0</span><small>${esc(u)}</small></div><p>${esc(t)}</p></div>`;
  $('#netk').innerHTML = [cell(N.routes, 'مسار', 'عدد المسارات'), cell(N.stops, 'نقطة', 'نقاط التوقف'), cell(N.km, 'كم', 'طول الشبكة'), cell(N.hours, 'ساعة', 'ساعات العمل'), cell(N.busesOnRoutes, 'حافلة', 'حافلات التشغيل'), cell(N.drivers, 'سائق', 'عدد السائقين')].join('');
  const staffN = sum(R.staff.map(t => t.names.length)), natN = sum(R.nationalities.map(n => n[1]));
  $('#teamH').textContent = `${staffN} في الإدارة والتشغيل و${natN} سائقاً من ${R.nationalities.length} جنسية`;
  $('#natSub').textContent = `العدد والنسبة من إجمالي ${natN} سائقاً`;
  // org pyramid: click a level to expand its names
  const W = [34, 46, 64, 84, 100];
  $('#org3').innerHTML = R.staff.map((t, i) => {
    const one = t.names.length === 1, cls = i === 0 ? 't0' : i === 1 ? 't1' : '';
    return `<div class="tier ${cls}" style="--w:${W[i]}%" ${one ? '' : `role="button" tabindex="0" aria-expanded="${i === 2}"`}><div class="tl"><b>${esc(t.title)}</b><em>${t.names.length}</em></div>
      <div class="nm">${t.names.map(n => `<span>${esc(n)}</span>`).join('')}</div></div>`;
  }).join('') + `<div class="tier base" style="--w:100%"><div class="tl"><b>السائقون</b><em>${natN}</em></div><small>من ${R.nationalities.length} جنسية</small></div>`;
  $$('#org3 .tier[role=button]').forEach(el => { const tog = () => el.setAttribute('aria-expanded', el.getAttribute('aria-expanded') !== 'true'); el.addEventListener('click', tog); el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tog(); } }); });
  const FA = R.facilities, ftot = sum(FA.services.map(s => sum(s[2].map(x => x[1]))));
  $('#facH').textContent = `${f(ftot)} ريال قيمة الخدمات المقدّمة للقطاعات الأخرى`;
  $('#fbr').innerHTML = `<button data-b="-1" aria-pressed="true">كل الفروع</button>` + FA.branches.map((b, i) => `<button data-b="${i}" aria-pressed="false">${esc(b)}</button>`).join('');
  const li = a => a.map(t => `<div class="li rv"><i></i><span>${esc(t)}</span></div>`).join('');
  $('#ach-l').innerHTML = li(R.achievements); $('#ini').innerHTML = li(R.initiatives); $('#ch').innerHTML = li(R.challenges);
  $('#prop').innerHTML = R.proposals.map(t => `<div class="rv">${esc(t)}</div>`).join('');
  $('#leaders').textContent = `${R.staff[0].title}: ${R.staff[0].names[0]} · ${R.staff[1].title}: ${R.staff[1].names[0]}`;
  $('#foot').textContent = `${R.org} · ${R.title} · ${R.coverage}`;

  /* ---------- KPI cards ---------- */
  let spk = [];
  function kcards() {
    spk.forEach(c => c.dispose()); spk = [];
    const { a, b, lab } = PER[S.per], ra = Math.max(a, ra0);
    const p = sum(rd.prev, a, b), c = sum(rd.curr, a, b), A = sum(rv.actual, a, b), T = sum(rv.target, a, b), vp = sum(vi.prev, a, b), vc = sum(vi.curr, a, b);
    const x25 = sum(rv.prevActual, ra, b), x26 = sum(rv.actual, ra, b), q25 = x25 / sum(rv.prevTarget, ra, b), q26 = x26 / sum(rv.target, ra, b);
    const H1 = S.per === 'h1', g = H1 ? A / rv.prevH1.actual - 1 : x26 / x25 - 1, ach = A / T;
    const mil = n => (n / 1e6).toFixed(2) + ' مليون';
    const K = [
      { t: 'نمو الإركاب', n: `<span class="up">${pct(c / p - 1)}</span>`, p: `ارتفع عدد الركاب من <b>${f(p)}</b> في ${R.prevYear} إلى <b>${f(c)}</b> في ${R.year}، بزيادة <b>${f(c - p)}</b> راكب.`, sp: rd.curr.slice(a, b), col: X.C.g },
      { t: 'نمو الإيراد', n: `<span class="up">${pct(g)}</span>`, p: H1 ? `ارتفعت الإيرادات من <b>${mil(rv.prevH1.actual)}</b> ريال إلى <b>${mil(A)}</b> ريال، بزيادة <b>${mil(A - rv.prevH1.actual)}</b>.` : `الإيراد${par(rlab(S.per))} ارتفع من <b>${mil(x25)}</b> في ${R.prevYear} إلى <b>${mil(x26)}</b> ريال.`, sp: rv.actual.slice(a, b), col: X.C.g },
      { t: 'تحقيق المستهدف', n: `<span class="${ach >= 1 ? 'up' : 'dn'}"><bdi dir="ltr">${(ach * 100).toFixed(1)}%</bdi></span>`, p: H1 ? `تحسن من <b>${Math.round(rv.prevH1.achievement * 100)}٪</b> في ${R.prevYear} إلى <b>${Math.round(ach * 100)}٪</b>، بزيادة <b>${Math.round(ach * 100 - rv.prevH1.achievement * 100)}</b> نقطة مئوية.` : `للفترة كاملة. ومقارنةً بـ ${R.prevYear}${par(rlab(S.per))} تحسنت من <b>${(q25 * 100).toFixed(1)}٪</b> إلى <b>${(q26 * 100).toFixed(1)}٪</b>.`, sp: rv.actual.slice(a, b).map((v, i) => v / rv.target[a + i] * 100), col: ach >= 1 ? X.C.g : X.C.red },
      { t: 'انخفاض قيمة المخالفات', n: `<span class="up">${pct(vc / vp - 1, 0)}</span>`, p: `من <b>${f(vp)}</b> إلى <b>${f(vc)}</b> ريال، بانخفاض <b>${f(vp - vc)}</b> ريال.`, sp: vi.curr.slice(a, b), col: X.C.g }
    ];
    $('#kcards').innerHTML = K.map((k, i) => `<div class="kc"><h3>${k.t} · <b style="color:var(--gold)">${lab}</b></h3><div class="num">${k.n}</div><p>${k.p}</p><div class="sp" id="sp${i}"></div></div>`).join('');
    $('#perl').textContent = PER[S.per].note;
    if (!window.echarts) return;
    K.forEach((k, i) => { const el = $('#sp' + i), ch = echarts.init(el); spk.push(ch);
      ch.setOption({ ...X.ANIM, grid: { left: 0, right: 0, top: 12, bottom: 0 }, xAxis: { type: 'category', show: false, boundaryGap: false, inverse: true }, yAxis: { type: 'value', show: false, scale: true },
        tooltip: { ...X.TT, axisPointer: { type: 'line', lineStyle: { color: X.C.g2 } }, formatter: q => `${M[a + q[0].dataIndex]}<br><b>${i === 2 ? q[0].value.toFixed(1) + '٪' : f(q[0].value)}</b>` },
        series: [{ type: 'line', data: k.sp, smooth: .45, symbol: 'circle', symbolSize: 7, showSymbol: false, lineStyle: { width: 3, color: k.col }, itemStyle: { color: k.col }, areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: k.col + '55' }, { offset: 1, color: k.col + '00' }]) } }] });
      new ResizeObserver(() => ch.resize()).observe(el); });
  }
  function totals() {
    const { a, b, span: lab } = PER[S.per], ra = Math.max(a, ra0);
    const p = sum(rd.prev, a, b), c = sum(rd.curr, a, b);
    $('#t-ride').innerHTML = `<span>${R.year}${par(lab)}<b>${f(c)}</b></span><span>${R.prevYear}${par(lab)}<b>${f(p)}</b></span><span>النمو<b class="up">${pct(c / p - 1)}</b></span>` + (S.per === 'all' ? `<span>${R.prevYear} السنة كاملة<b>${f(r25full)}</b></span>` : '');
    const A = sum(rv.actual, a, b), T = sum(rv.target, a, b), x5 = sum(rv.prevActual, ra, b), x6 = sum(rv.actual, ra, b);
    $('#t-rev').innerHTML = `<span>الإيراد الفعلي${par(lab)}<b>${f(A, 2)}</b></span><span>المستهدف<b>${f(T)}</b></span><span>نسبة التحقق<b class="${A >= T ? 'up' : 'dn'}"><bdi dir="ltr">${(A / T * 100).toFixed(1)}%</bdi></b></span><span>الفرق<b class="${A >= T ? 'up' : 'dn'}"><bdi dir="ltr">${f(A - T, 2)}</bdi></b></span><span>نمو الإيراد${par(rlab(S.per))}<b class="up">${pct(x6 / x5 - 1)}</b></span>`;
    const vp = sum(vi.prev, a, b), vc = sum(vi.curr, a, b);
    $('#t-vio').innerHTML = `<span>${R.year}${par(lab)}<b>${f(vc)}</b></span><span>${R.prevYear}${par(lab)}<b>${f(vp)}</b></span><span>التغير<b class="up">${pct(vc / vp - 1)}</b></span>`;
  }
  /* click a month → detail panel */
  const detRide = i => { const p = rd.prev[i], c = rd.curr[i];
    $('#d-ride').innerHTML = `<b>${M[i]}</b><span><em>${R.prevYear}:</em> ${f(p)}</span><span><em>${R.year}:</em> ${f(c)}</span>` + (c != null && p ? `<span><em>التغير:</em> ${pct(c / p - 1)}</span>` : `<span class="miss">${R.year} غير متوفر</span>`); };
  const detRev = i => { const A = rv.actual[i], T = rv.target[i], P = rv.prevActual[i];
    $('#d-rev').innerHTML = `<b>${M[i]}</b>` + (A == null ? `<span class="miss">بيانات ${M[i]} ${R.year} غير متوفرة</span>` : `<span><em>الفعلي:</em> ${f(A, 2)}</span><span><em>المستهدف:</em> ${f(T)}</span><span><em>التحقق:</em> <bdi dir="ltr">${(A / T * 100).toFixed(1)}%</bdi></span>`) + (P != null && A != null ? `<span><em>مقابل ${R.prevYear}:</em> ${pct(A / P - 1)}</span>` : ''); };
  const bestRide = rd.curr.slice(0, LM).reduce((bi, v, i, arr) => (v / rd.prev[i] > arr[bi] / rd.prev[bi] ? i : bi), 0);
  $('#d-ride').innerHTML = $('#d-rev').innerHTML = '<em>اختر شهراً من المخطط لعرض تفاصيله</em>';
  X.HOOKS['c-ride'] = ch => ch.on('click', e => detRide(PER[S.per].a + e.dataIndex));
  X.HOOKS['c-rev'] = ch => ch.on('click', e => detRev(PER[S.per].a + e.dataIndex));

  /* ---------- filters ---------- */
  const seg = (id, key, fn) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $(id).querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); fn(b.dataset[key]); });
  seg('#per', 'p', v => { S.per = v; kcards(); totals(); X.redraw('c-ride', 'c-vio', 'c-rev', 'c-ann'); });
  seg('#rmode', 'm', v => { S.rmode = v; X.redraw('c-ride'); });
  seg('#vmode', 'm', v => { S.vmode = v; X.redraw('c-vio'); });
  seg('#rvm', 'm', v => { S.rvm = v; X.redraw('c-rev'); });
  seg('#nmode', 'm', v => { S.nmode = v; X.redraw('c-nat'); });
  seg('#fbr', 'b', v => { S.fb = +v; X.redraw('c-fac', 'c-facb'); });
  kcards(); totals();
  X.observe(['c-ride', 'c-vio', 'c-rev', 'c-ann', 'c-fleet', 'c-trips', 'c-nat', 'c-fac', 'c-facb']);

  /* ---------- section nav + progress ---------- */
  const secs = $$('section[data-nav]');
  $('#dots').innerHTML = secs.map(s => `<a href="#${s.id}" aria-label="${esc(s.dataset.nav)}"><i></i><span>${esc(s.dataset.nav)}</span></a>`).join('');
  const links = $$('#dots a');
  function onScroll() {
    const h = document.documentElement.scrollHeight - innerHeight;
    $('#prog').style.transform = `scaleX(${h > 0 ? scrollY / h : 0})`;
    let k = 0; secs.forEach((s, i) => { if (s.getBoundingClientRect().top < innerHeight * 0.45) k = i; });
    links.forEach((l, i) => { l.classList.toggle('on', i === k); if (i === k) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current'); });
  }
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  addEventListener('keydown', e => { // keyboard: arrows / PageUp/Down jump between sections (presenter mode)
    if (e.target.closest('input,textarea,select,button,[role=button]')) return;
    const cur = links.findIndex(l => l.classList.contains('on'));
    if (e.key === 'PageDown') { e.preventDefault(); secs[Math.min(secs.length - 1, cur + 1)].scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); }
    if (e.key === 'PageUp') { e.preventDefault(); secs[Math.max(0, cur - 1)].scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); }
  });
  $('#again').addEventListener('click', () => { scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); window.SCENE3D?.burst?.(); });

  /* ---------- scroll animations ---------- */
  if (window.gsap && window.ScrollTrigger && !reduce) {
    document.documentElement.classList.remove('no-gsap');
    gsap.registerPlugin(ScrollTrigger);
    gsap.utils.toArray('.rv').filter(el => !el.closest('.hero,.opening')).forEach(el => gsap.to(el, { opacity: 1, y: 0, duration: 1.1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 92%' } }));
    gsap.to('.opening .rv', { opacity: 1, y: 0, duration: 1.4, ease: 'power3.out', stagger: .2, delay: .6 });
    gsap.to('.opening .in', { opacity: 0, ease: 'none', scrollTrigger: { trigger: '.opening', start: 'top top', end: '45% top', scrub: true } });
    gsap.utils.toArray('.hero .rv').forEach((el, i) => gsap.to(el, { opacity: 1, y: 0, duration: 1.2, ease: 'power3.out', delay: i * .12, scrollTrigger: { trigger: '.hero', start: 'top 60%' } }));
    ScrollTrigger.batch('.kc', { start: 'top 90%', onEnter: b => gsap.from(b, { y: 50, opacity: 0, stagger: .12, duration: 1, ease: 'power3.out' }) });
    $$('[data-count]').forEach(el => { const o = { v: 0 }; gsap.to(o, { v: +el.dataset.to, duration: 2.2, ease: 'power2.out', scrollTrigger: { trigger: el, start: 'top 88%' }, onUpdate: () => setNum(el, o.v) }); });
    $$('.xp').forEach(el => { gsap.to(el, { clipPath: 'inset(0% 0% 0% 0% round 0px)', ease: 'none', scrollTrigger: { trigger: el, start: 'top 95%', end: 'top 15%', scrub: true } });
      gsap.to(el.querySelector('img'), { yPercent: 8, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } }); });
    ScrollTrigger.addEventListener('refresh', () => window.SCENE3D?.measure?.());
  } else {
    document.documentElement.classList.add('no-gsap');
    $$('[data-count]').forEach(el => setNum(el, +el.dataset.to));
    $$('.xp').forEach(x => x.style.clipPath = 'none');
  }

  /* ---------- start ---------- */
  function ready() { document.documentElement.classList.add('ready'); if (window.SCENE3D && window.SCENE3D.ok) window.SCENE3D.start(); }
  if (document.readyState === 'complete') setTimeout(ready, 200); else addEventListener('load', () => setTimeout(ready, 200));
  setTimeout(() => document.documentElement.classList.add('ready'), 6000); // never block on slow assets
})();
