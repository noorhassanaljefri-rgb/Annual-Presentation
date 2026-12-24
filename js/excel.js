/* =====================================================================
   HIDDEN EXCEL UPDATE — a tiny dot at the very bottom of the page.
   Click it, choose «تقرير السنة.xlsx», and every figure on the page is
   rebuilt from the workbook (parsed in the browser with SheetJS; nothing
   is uploaded anywhere). The result is kept in this browser only.
   Sheets are found by their names/headers, not fixed cell positions:
     نظره عامة       ridership, revenue (current + previous year), violations
     موارد المشروع   nationalities, staff (name + title), fleet, trips, cycles
     المسارات        routes, stops, buses, drivers, hours, km
     إدارة المرافق   per-branch counts and amounts for the five services
     عوائق وتحديات   challenges        إنجازات   achievements
   ===================================================================== */
(function () {
  'use strict';
  const KEY = 'saptco-report-override';
  const SHEETJS = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  const EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  const AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const norm = s => String(s ?? '').replace(/[\u064B-\u065F]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').replace(/[:：]/g, '').trim().toLowerCase();
  const clean = s => String(s ?? '').replace(/\s+/g, ' ').replace(/([A-Za-z0-9])([\u0600-\u06FF])/g, '$1 $2').replace(/[:：]\s*$/, '').replace(/\.\s*$/, '').trim();
  const num = v => (v === null || v === undefined || v === '') ? null : (typeof v === 'number' ? v : (isNaN(+String(v).replace(/,/g, '')) ? null : +String(v).replace(/,/g, '')));
  const monthIdx = v => { const n = norm(v); let i = EN.indexOf(n); if (i < 0) i = AR.map(norm).indexOf(n); if (i < 0 && typeof v === 'number' && v >= 1 && v <= 12) i = v - 1; return i; };
  const fixBranch = s => clean(s).replace(/ه(\s|$)/g, 'ة$1');

  function grid(ws) { return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true }); }
  function findSheet(wb, keys) {
    const names = wb.SheetNames;
    for (const k of keys) { const n = names.find(x => norm(x).includes(norm(k))); if (n) return grid(wb.Sheets[n]); }
    return null;
  }
  // locate a header cell anywhere in the sheet
  function findCells(g, pred) { const out = []; g.forEach((row, r) => (row || []).forEach((v, c) => { if (v != null && pred(norm(v), v)) out.push({ r, c }); })); return out; }
  // read a 12-month series: month names in column mc, values in column vc, below header row hr
  function series(g, hr, mc, vc) {
    const a = Array(12).fill(null);
    for (let r = hr + 1; r < g.length; r++) { const row = g[r] || []; const m = monthIdx(row[mc]); if (m < 0) continue; a[m] = num(row[vc]); }
    return a;
  }
  const yearOf = s => { const m = String(s).match(/(20\d\d)/); return m ? +m[1] : null; };

  function parse(wb) {
    const out = {}, notes = [];
    /* ---------- overview ---------- */
    const ov = findSheet(wb, ['نظره عامة', 'نظرة عامة', 'overview']);
    if (!ov) throw new Error('لم أجد ورقة «نظره عامة» في الملف');
    const ride = findCells(ov, n => n.includes('الاركاب') || n.includes('الركاب'));
    if (ride.length < 2) throw new Error('لم أجد أعمدة الركاب للسنتين في «نظره عامة»');
    const rideCols = ride.map(x => ({ ...x, y: yearOf(ov[x.r][x.c]) })).filter(x => x.y).sort((a, b) => a.y - b.y);
    const prevC = rideCols[0], currC = rideCols[rideCols.length - 1];
    const hr = currC.r, monthCol = (row => row.findIndex(v => norm(v) === 'الشهر'))(ov[hr] || []);
    out.year = currC.y; out.prevYear = prevC.y;
    out.ridership = { prev: series(ov, hr, monthCol, prevC.c), curr: series(ov, hr, monthCol, currC.c) };
    // revenue blocks: each «عدد الايراد الفعلي» header with its own month column on the left
    const revs = findCells(ov, n => n.includes('الايراد الفعلي')).map(x => {
      let mc = x.c - 1; while (mc >= 0 && norm((ov[x.r] || [])[mc]) !== 'الشهر') mc--;
      const tc = (ov[x.r] || []).findIndex((v, i) => i > x.c && norm(v).includes('المستهدف'));
      const actual = series(ov, x.r, mc, x.c), target = tc > 0 ? series(ov, x.r, mc, tc) : Array(12).fill(null);
      return { actual, target, first: actual.findIndex(v => v != null) };
    });
    if (revs.length) {
      // the block that starts in January is the current year; a block starting later is the previous year (as in the report)
      const cur = revs.find(b => b.first === 0) || revs[0], prev = revs.find(b => b !== cur);
      out.revenue = Object.assign({}, window.REPORT.revenue, { actual: cur.actual, target: cur.target });
      if (prev) { out.revenue.prevActual = prev.actual; out.revenue.prevTarget = prev.target; }
    } else notes.push('لم أجد بيانات الإيراد');
    const vio = findCells(ov, n => n.includes('المخالفات'));
    if (vio.length) {
      const vc = vio.map(x => ({ ...x, y: yearOf(ov[x.r][x.c]) })).filter(x => x.y);
      const mcol = c => { let m = c - 1; while (m >= 0 && norm((ov[vc[0].r] || [])[m]) !== 'الشهر') m--; return m; };
      const vp = vc.find(x => x.y === out.prevYear), vcur = vc.find(x => x.y === out.year);
      if (vp && vcur) out.violations = { prev: series(ov, vp.r, mcol(Math.min(vp.c, vcur.c)), vp.c), curr: series(ov, vcur.r, mcol(Math.min(vp.c, vcur.c)), vcur.c) };
    }
    // months with current-year data
    let lm = 0; out.ridership.curr.forEach((v, i) => { if (v != null) lm = i + 1; });
    out.lastMonth = lm || 12;
    // a month with no ridership yet is treated as not available everywhere (avoids zeros posing as data)
    for (let i = out.lastMonth; i < 12; i++) {
      if (out.revenue) { out.revenue.actual[i] = null; out.revenue.target[i] = null; }
    }

    /* ---------- resources: nationalities, staff, fleet, trips ---------- */
    const rs = findSheet(wb, ['موارد المشروع', 'الموارد']);
    if (rs) {
      const nh = findCells(rs, n => n === 'الجنسيات' || n.includes('الجنسيه'))[0];
      if (nh) { const nat = [];
        for (let r = nh.r + 1; r < rs.length; r++) { const row = rs[r] || [], k = clean(row[nh.c]), v = num(row[nh.c + 1]); if (!k) break; if (/مجموع|الاجمالي|اجمالي/.test(norm(k))) break; if (v != null) nat.push([k, v]); }
        if (nat.length) out.nationalities = nat.sort((a, b) => b[1] - a[1]); }
      const th = findCells(rs, n => n.includes('المسمى'))[0], nmh = findCells(rs, n => n === 'اسم' || n === 'الاسم')[0];
      if (th && nmh) {
        const PL = { 'مدير المشروع': 'مدير المشروع', 'نائب المدير': 'نائب المدير', 'مشرف تشغيل': 'مشرفو التشغيل', 'اخصائي تشغيل': 'أخصائيو التشغيل', 'مامور تشغيل': 'مأمورو التشغيل' };
        const groups = new Map();
        for (let r = th.r + 1; r < rs.length; r++) { const row = rs[r] || [], t = clean(row[th.c]), n = clean(row[nmh.c]); if (!t || !n) continue;
          const key = norm(t); if (!groups.has(key)) groups.set(key, { title: PL[key] || t, names: [] }); groups.get(key).names.push(n); }
        if (groups.size) out.staff = [...groups.values()];
      }
      const fh = findCells(rs, n => n.includes('نوع الحافل'))[0];
      if (fh) { const fl = [];
        for (let r = fh.r + 1; r < rs.length; r++) { const row = rs[r] || [], k = clean(row[fh.c]), v = num(row[fh.c + 1]); if (!k) break; if (/مجموع|اجمالي/.test(norm(k))) break; if (v != null) fl.push([k, v]); }
        if (fl.length) out.fleet = fl.sort((a, b) => b[1] - a[1]); }
      const kv = (re) => { const c = findCells(rs, n => re.test(n))[0]; return c ? num((rs[c.r] || [])[c.c + 1]) : null; };
      const trips = kv(/الرحلات المنفذ/), cycles = kv(/الدورات المنفذ/);
      out.network = Object.assign({}, window.REPORT.network);
      if (trips != null) out.network.trips = trips; if (cycles != null) out.network.cycles = cycles;
    }
    /* ---------- routes sheet ---------- */
    const rt = findSheet(wb, ['المسارات']);
    if (rt) {
      out.network = out.network || Object.assign({}, window.REPORT.network);
      const map = [[/المسارات/, 'routes'], [/نقاط التوقف/, 'stops'], [/الحافلات/, 'busesOnRoutes'], [/السائقين/, 'drivers'], [/ساعات/, 'hours'], [/كيلو|كم/, 'km']];
      rt.forEach(row => { if (!row) return; const k = norm(row[0]), v = num(row[1]); if (v == null) return; const m = map.find(([re]) => re.test(k)); if (m) out.network[m[1]] = v; });
    }
    /* ---------- facilities ---------- */
    const fa = findSheet(wb, ['إدارة المرافق', 'المرافق']);
    if (fa) {
      const hrow = fa.findIndex(row => (row || []).some(v => norm(v) === 'الفرع'));
      if (hrow >= 0) {
        const H = fa[hrow].map(norm);
        const SV = [['الغرف', 'غرفة', /الغرف/], ['الغسيل', 'غسلة', /الغسلات|الغسيل/], ['مواقف الحافلات', 'موقف', /مواقف حافلات|مواقف الحافلات/], ['مواقف السيارات', 'موقف', /مواقف السيارات/], ['مساحة المكاتب', 'م²', /مساحه المكاتب|المكاتب/]];
        const col = (re, isAmount) => H.findIndex(h => re.test(h) && (isAmount ? h.includes('مبلغ') : !h.includes('مبلغ')));
        const branches = [], rows = [];
        for (let r = hrow + 1; r < fa.length; r++) { const row = fa[r] || [], b = clean(row[H.indexOf('الفرع')]); if (!b) continue; branches.push(fixBranch(b)); rows.push(row); }
        out.facilities = { branches, services: SV.map(([n, u, re]) => [n, u, rows.map(row => [num(row[col(re, false)]) || 0, num(row[col(re, true)]) || 0])]) };
      }
    }
    /* ---------- challenges & achievements ---------- */
    const list = (keys, skip) => { const s = findSheet(wb, keys); if (!s) return null; const L = [];
      s.forEach((row, r) => { if (!row) return; const t = clean(row[1] ?? row[0]); if (!t || r === 0 || skip.test(norm(t))) return; L.push(t); }); return L.length ? L : null; };
    const ch = list(['عوائق وتحديات', 'عوائق', 'التحديات'], /^عوائق وتحديات$/); if (ch) out.challenges = ch;
    const ac = list(['إنجازات', 'الانجازات'], /^انجازات/); if (ac) out.achievements = ac.map(t => t.replace(/^جاوز/, 'تجاوز'));
    out.title = 'الأداء التشغيلي لعام ' + out.year;
    out.coverage = String(out.year);
    return { data: out, notes };
  }

  /* ---------- UI: tiny dot + small panel ---------- */
  const css = `.xl-dot{position:relative;display:block;width:8px;height:8px;margin:14px auto 4px;border:0;border-radius:50%;background:#d1a743;opacity:.08;cursor:pointer;padding:0;transition:opacity .3s}
  .xl-dot:hover,.xl-dot:focus-visible{opacity:.6}
  .xl-panel{position:fixed;inset:auto 0 0 0;margin:auto;bottom:24px;z-index:60;width:min(92vw,420px);border:1px solid #d1a74355;border-radius:18px;background:#14110ef7;box-shadow:0 30px 60px -20px #000;padding:20px;color:#f3ece1;font:15px/1.6 "IBM Plex Sans Arabic",Tahoma,sans-serif;direction:rtl;display:none}
  .xl-panel.on{display:block}.xl-panel h4{margin:0 0 6px;font:600 17px Alexandria,sans-serif}.xl-panel p{margin:0 0 14px;color:#a59c8e;font-size:13.5px}
  .xl-panel .row{display:flex;flex-wrap:wrap;gap:8px}.xl-panel button{min-height:44px;padding:8px 16px;border-radius:12px;border:1px solid #d1a74366;background:#0a0908;color:#f3ece1;cursor:pointer;font:inherit}
  .xl-panel button.pri{background:#d1a743;color:#140f06;border-color:#d1a743;font-weight:500}.xl-panel .msg{margin-top:12px;font-size:13.5px;min-height:20px}.xl-panel .err{color:#e2574c}.xl-panel .ok{color:#9fd49a}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const foot = document.getElementById('foot');
  const dot = document.createElement('button'); dot.className = 'xl-dot'; dot.type = 'button'; dot.setAttribute('aria-label', 'تحديث البيانات من ملف Excel');
  (foot ? foot.parentNode.insertBefore(dot, foot.nextSibling) : document.body.appendChild(dot));
  const src = window.REPORT_SOURCE;
  const panel = document.createElement('div'); panel.className = 'xl-panel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'تحديث البيانات');
  panel.innerHTML = `<h4>تحديث البيانات من Excel</h4><p>${src ? 'المعروض الآن من ملف «' + String(src.file).replace(/[<>&"']/g, '') + '».' : 'المعروض الآن هو البيانات الأصلية.'} اختر ملف «تقرير السنة» بنفس أوراقه، وتتحدث كل الأرقام. يُحفظ التحديث في هذا المتصفح فقط.</p>
    <div class="row"><button class="pri" data-a="pick">اختيار ملف Excel</button>${src ? '<button data-a="reset">استعادة البيانات الأصلية</button>' : ''}<button data-a="close">إغلاق</button></div>
    <input type="file" accept=".xlsx,.xls,.xlsm" hidden><div class="msg" aria-live="polite"></div>`;
  document.body.appendChild(panel);
  const input = panel.querySelector('input'), msg = panel.querySelector('.msg');
  const say = (t, cls) => { msg.className = 'msg ' + (cls || ''); msg.textContent = t; };
  dot.addEventListener('click', () => panel.classList.toggle('on'));
  panel.addEventListener('click', e => { const a = e.target.closest('button')?.dataset.a; if (!a) return;
    if (a === 'close') panel.classList.remove('on');
    if (a === 'pick') input.click();
    if (a === 'reset') { try { localStorage.removeItem(KEY); } catch (er) { } location.reload(); } });
  addEventListener('keydown', e => { if (e.key === 'Escape') panel.classList.remove('on'); });

  function loadSheetJS() { return window.XLSX ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = SHEETJS; s.onload = ok; s.onerror = () => no(new Error('تعذر تحميل قارئ ملفات Excel، تأكد من الاتصال بالإنترنت')); document.head.appendChild(s); }); }
  input.addEventListener('change', async () => {
    const file = input.files[0]; if (!file) return;
    say('جاري قراءة الملف…');
    try {
      await loadSheetJS();
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const { data, notes } = parse(wb);
      try { localStorage.setItem(KEY, JSON.stringify({ file: file.name, at: Date.now(), data })); }
      catch (er) { throw new Error('المتصفح لا يسمح بحفظ البيانات هنا'); }
      say('تم تحديث البيانات' + (notes.length ? ' (' + notes.join('، ') + ')' : '') + '. جاري إعادة عرض الصفحة…', 'ok');
      setTimeout(() => { scrollTo(0, 0); location.reload(); }, 900);
    } catch (er) { say(er.message || 'تعذرت قراءة الملف', 'err'); }
    input.value = '';
  });
  window.REPORT_EXCEL = { parse };
})();
