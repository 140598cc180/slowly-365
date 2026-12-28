(() => {
  'use strict';

  const dayMs = 86400000;
  const db = window.SlowlyData;
  const calories = window.SlowlyCalories;
  const energy = window.SlowlyEnergy;
  const numericFields = ['weight','waist','sleep','restingKcal','activeKcal'];
  const {start: firstDay, end: lastDay} = db;
  const byId = id => document.getElementById(id);
  const form = byId('dailyForm');
  const checks = [...document.querySelectorAll('[data-check]')];
  const mealStatuses = ['breakfastStatus', 'dinnerStatus'];
  const fields = [...numericFields, 'mealNote', 'note', 'planMode', 'energyComplete', ...mealStatuses].map(byId).filter(Boolean);
  const checkKey = field => field.dataset.check === 'meals' ? 'diet' : field.dataset.check;
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  // Keep day arithmetic in UTC, and derive "today" from the user's local calendar.
  const dayNumber = iso => Date.parse(iso + 'T00:00:00Z') / dayMs;
  const isoDay = ordinal => new Date(ordinal * dayMs).toISOString().slice(0, 10);
  const parseDay = iso => new Date(iso + 'T00:00:00Z');
  const localToday = () => {
    const d = new Date();
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  };
  const inPeriod = iso => iso >= firstDay && iso <= lastDay;
  const clampDay = iso => iso < firstDay ? firstDay : iso > lastDay ? lastDay : iso;
  const shortDate = iso => Number(iso.slice(5, 7)) + '月' + Number(iso.slice(8)) + '日';
  const monthKeys = [];
  for (let d = dayNumber(firstDay); d <= dayNumber(lastDay); d++) {
    const month = isoDay(d).slice(0, 7);
    if (month !== monthKeys[monthKeys.length - 1]) monthKeys.push(month);
  }

  const weeklyPlan = [
    ['包子、豆浆、鸡蛋', '米饭、牛肉、蔬菜', '土豆、鸡肉、青菜', '休息日。可以出门散步，或在家轻松舒展。'],
    ['鸡蛋、牛奶、全麦面包', '米饭、鸡腿、青菜', '米饭、番茄牛肉、蔬菜', '居家力量 15–20 分钟。按体力选深蹲、上斜俯卧撑或臀桥，组间休息。'],
    ['燕麦、牛奶、鸡蛋', '米饭、清蒸鱼、青菜', '红薯、虾仁、豆腐', '利用通勤快走 20 分钟，可以拆成两个 10 分钟。'],
    ['包子、鸡蛋、无糖豆浆', '米饭、瘦肉、两份蔬菜', '牛肉面、青菜', '午饭后和晚饭后各走 10 分钟，按舒适的步速出发。'],
    ['全麦三明治、牛奶', '米饭、鸡肉、青菜', '米饭、鱼肉、菌菇', '居家力量 15–20 分钟。可选弹力带划船、臀桥和死虫式，按体力调整。'],
    ['玉米、鸡蛋、牛奶', '米饭、番茄炒蛋、瘦肉', '米饭、鸡肉、蔬菜', '通勤或晚饭后快走 20 分钟。久坐学习时也可以起身走动。'],
    ['燕麦、鸡蛋、酸奶', '按聚餐安排正常用餐', '米饭、鱼虾、蔬菜', '留 20–30 分钟散步，选择自己喜欢的路线。']
  ];

  let records = {};
  let session;
  let timer;
  let saveQueue = Promise.resolve();
  let switchIntent = 0;
  let chartPoints = [];
  let chartWidth = 0;

  function feedback(id, text, error = false) {
    const node = byId(id);
    node.textContent = text;
    node.dataset.state = error ? 'error' : 'ok';
  }

  function refreshPlan() {
    const plan = weeklyPlan[parseDay(session.date).getUTCDay()];
    ['breakfastPlan', 'lunchPlan', 'dinnerPlan', 'exercisePlan'].forEach((id, i) => {
      byId(id).textContent = plan[i];
    });
    if (byId('planMode').value === 'busy') {
      byId('exercisePlan').textContent = '实验间隙或午晚餐后，各走 10 分钟。力量训练可以改期。';
    } else if (byId('planMode').value === 'deadline') {
      byId('exercisePlan').textContent = '优先按时吃饭和休息。久坐间隙起身走动，今天的专项运动可以留到改天。';
    }
    byId('habitCount').textContent = checks.filter(el => el.checked).length + ' / ' + checks.length;
  }

  function renderCalendar() {
    const month = session.date.slice(0, 7);
    const monthIndex = monthKeys.indexOf(month);
    byId('calendarMonth').value = month;
    byId('previousMonth').disabled = monthIndex === 0;
    byId('nextMonth').disabled = monthIndex === monthKeys.length - 1;
    const today = localToday();
    byId('todayButton').disabled = !inPeriod(today);
    byId('todayButton').title = inPeriod(today) ? '定位到今天' : '今天在计划日期范围外';
    const start = dayNumber(month + '-01');
    const offset = (parseDay(month + '-01').getUTCDay() + 6) % 7;
    const grid = byId('calendarGrid');
    const hasFocus = grid.contains(document.activeElement);
    const cells = document.createDocumentFragment();
    for (let i = 0; i < offset; i++) {
      const blank = document.createElement('span');
      blank.setAttribute('aria-hidden', 'true');
      cells.append(blank);
    }
    for (let n = start; isoDay(n).startsWith(month); n++) {
      const iso = isoDay(n);
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.date = iso;
      button.textContent = String(n - start + 1);
      button.disabled = !inPeriod(iso);
      button.setAttribute('aria-pressed', String(iso === session.date));
      if (today === iso) button.setAttribute('aria-current', 'date');
      const hasRecord = !button.disabled && !!records[iso];
      if (hasRecord) button.classList.add('has-record');
      button.setAttribute('aria-label', iso + (hasRecord ? '，已有记录' : '') + (button.disabled ? '，计划范围外' : ''));
      cells.append(button);
    }
    grid.replaceChildren(cells);
    if (hasFocus) grid.querySelector('[aria-pressed="true"]')?.focus({preventScroll: true});
  }

  function openDay(date, message) {
    clearTimeout(timer);
    const saved = records[date] || db.blank();
    session = {date, saved, dirty: false, revision: 0};
    for (const name of numericFields) if (byId(name)) byId(name).value = saved[name] ?? '';
    if (byId('energyComplete')) byId('energyComplete').checked = saved.energyComplete;
    for (const name of mealStatuses) byId(name).value = saved[name];
    byId('mealNote').value = calories ? calories.strip(saved.meals) : saved.meals;
    calories?.render(byId('mealNote').value);
    byId('note').value = saved.note;
    byId('planMode').value = saved.mode;
    checks.forEach(field => { field.checked = saved.checks[checkKey(field)]; });
    byId('selectedDate').textContent = shortDate(date) + ' · ' + weekdays[parseDay(date).getUTCDay()];
    byId('recordDate').textContent = shortDate(date);
    byId('dayIndex').textContent = String(dayNumber(date) - dayNumber(firstDay) + 1).padStart(2, '0');
    feedback('status', message ?? (records[date] ? '已读取本机记录' : '填写后自动保存在本机'));
    refreshPlan();
    renderCalendar();
    refreshEnergy();
  }

  function refreshEnergy() {
    if (!energy || !calories || !byId('restingKcal')) return;
    const row = snapshot();
    const prior = Object.entries(records).filter(([date,r]) => date < session.date && Number.isFinite(r.weight) && r.weight > 0).sort(([a],[b]) => b.localeCompare(a))[0];
    const current = Number.isFinite(row.weight) && row.weight > 0;
    energy.render(row, session.date, current ? row.weight : prior?.[1].weight, current ? session.date : prior?.[0], calories.summarize(byId('mealNote').value));
  }

  function snapshot() {
    const record = db.blank();
    for (const name of numericFields) {
      const field = byId(name);
      record[name] = !field || field.value === '' ? null : field.valueAsNumber;
    }
    record.energyComplete = byId('energyComplete')?.checked ?? false;
    record.mode = byId('planMode').value;
    const mealText = byId('mealNote').value;
    record.meals = calories ? (mealText === calories.strip(session.saved.meals) ? session.saved.meals : calories.serialize(mealText)) : mealText;
    record.note = byId('note').value;
    for (const name of mealStatuses) record[name] = byId(name).value;
    checks.forEach(field => { record.checks[checkKey(field)] = field.checked; });
    return record;
  }

  function saveDraft(explicit = false) {
    clearTimeout(timer);
    if (!form.checkValidity()) {
      if (explicit) form.reportValidity();
      feedback('status', '有数值尚未填写完整，请检查标记的输入框。', true);
      return Promise.resolve(false);
    }
    const owner = session;
    if (!owner.dirty) {
      if (explicit) feedback('status', records[owner.date] ? '已保存在本机' : '可填写任意一项，开始记录这一天。');
      return Promise.resolve(true);
    }
    const record = snapshot();
    const revision = owner.revision;
    const write = async () => {
      try {
        if (owner.dirty) {
          await db.save(owner.date, record, owner.saved);
          owner.saved = record;
          records = db.read();
          if (owner.revision === revision) owner.dirty = false;
          renderCalendar();
          renderTrends();
        }
        if (session === owner && !owner.dirty) feedback('status', '已保存在本机');
        return true;
      } catch (error) {
        if (session === owner) feedback('status', error.message, true);
        return false;
      }
    };
    saveQueue = saveQueue.then(write, write);
    return saveQueue;
  }

  function edited() {
    session.dirty = true;
    session.revision++;
    refreshPlan();
    feedback('status', '有待保存的更改');
    clearTimeout(timer);
    timer = setTimeout(() => { void saveDraft(); }, 450);
  }

  async function selectDay(date) {
    if (!inPeriod(date) || session.date === date) return;
    const request = ++switchIntent;
    const success = await saveDraft(true);
    if (request !== switchIntent) return;
    if (!success || session.dirty) {
      byId('calendarMonth').value = session.date.slice(0, 7);
      if (!success && window.confirm('当前日期有未保存的更改。放弃这些更改并切换日期？')) {
        try { records = db.read(); } catch (error) { feedback('status', error.message, true); return; }
        openDay(date);
      }
      return;
    }
    openDay(date);
  }

  function selectMonth(month) {
    const first = parseDay(month + '-01');
    const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    const number = Math.min(days, Number(session.date.slice(8)));
    void selectDay(clampDay(month + '-' + String(number).padStart(2, '0')));
  }

  function buildSeries() {
    const points = Object.entries(records)
      .filter(([date, row]) => inPeriod(date) && Number.isFinite(row.weight))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, row]) => ({date, day: dayNumber(date), value: row.weight}));
    let start = 0;
    let sum = 0;
    for (const [index, point] of points.entries()) {
      while (points[start].day < point.day - 6) sum -= points[start++].value;
      sum += point.value;
      point.mean = sum / (index - start + 1);
    }
    return points;
  }

  const ns = 'http://www.w3.org/2000/svg';
  function svgNode(tag, attrs, content) {
    const el = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    if (content != null) el.textContent = content;
    return el;
  }

  function paintPlot(host) {
    const width = Math.max(248, Math.floor(host.clientWidth || 520));
    chartWidth = width;
    const height = 185;
    const left = 46, right = width - 21, top = 22, bottom = height - 30;
    const points = chartPoints;
    const svg = svgNode('svg', {viewBox: '0 0 ' + width + ' ' + height, width: '100%', height, role: 'img',
      'aria-label': points.length ? '体重随日期变化，实线为实测，虚线为当日及前六天内所测体重的平均值。数据见下表。' : '体重趋势，目前没有称重记录。'});
    svg.style.display = 'block';
    const values = points.map(p => p.value);
    const min = values.length ? Math.min(...values) : 0;
    const max = values.length ? Math.max(...values) : 1;
    const span = Math.max(1, max - min);
    const lo = Math.max(0, Math.floor((min - span * 0.1) * 10) / 10);
    const hi = Math.ceil((max + span * 0.1) * 10) / 10;
    const y = value => bottom - (value - lo) / (hi - lo) * (bottom - top);
    const ink = 'var(--forest, #205c4c)', orange = 'var(--amber, #ab6d33)';
    const muted = 'var(--muted, #516860)', grid = 'var(--line, #d8dfd6)';
    for (let i = 0; i < 4; i++) {
      const yy = top + i * (bottom - top) / 3;
      svg.append(svgNode('line', {x1: left, x2: right, y1: yy, y2: yy, stroke: grid, 'stroke-dasharray': '3 4'}));
      if (points.length) svg.append(svgNode('text', {x: left - 7, y: yy + 4, 'text-anchor': 'end', fill: muted, 'font-size': 12}, (hi - (hi - lo) * i / 3).toFixed(1)));
    }
    if (!points.length) {
      const w = Math.min(width - 22, 255);
      svg.append(svgNode('rect', {x: (width - w) / 2, y: 63, width: w, height: 54, rx: 8, fill: '#fff', opacity: .95}));
      svg.append(svgNode('text', {x: width / 2, y: 95, 'text-anchor': 'middle', fill: muted, 'font-size': 14}, '记下第一次体重，曲线将从这里开始'));
    } else {
      const first = points[0].day, last = points[points.length - 1].day;
      const x = day => first === last ? (left + right) / 2 : left + (day - first) / (last - first) * (right - left);
      const ticks = Math.min(last - first + 1, width < 400 ? 3 : 5);
      for (let i = 0; i < ticks; i++) {
        const day = ticks === 1 ? first : Math.round(first + i * (last - first) / (ticks - 1));
        svg.append(svgNode('text', {x: x(day), y: bottom + 21, 'font-size': 12, fill: muted, 'text-anchor': 'middle'}, isoDay(day).slice(5).replace('-', '/')));
      }
      for (const [key, stroke] of [['value', ink], ['mean', orange]]) {
        const line = points.map(p => x(p.day) + ',' + y(p[key])).join(' ');
        svg.append(svgNode('polyline', {points: line, fill: 'none', stroke, 'stroke-width': 2.4, 'stroke-dasharray': key === 'mean' ? '5 4' : 'none', 'stroke-linejoin': 'round'}));
      }
      for (const p of points) {
        const dot = svgNode('circle', {cx: x(p.day), cy: y(p.value), r: points.length > 90 ? 1.8 : 3.4, fill: ink});
        dot.append(svgNode('title', {}, p.date + '　' + p.value + ' kg　7 日均值 ' + p.mean.toFixed(1) + ' kg'));
        svg.append(dot);
      }
    }
    host.replaceChildren(svg);
  }

  function renderPriorRecords() {
    const host = byId('priorRecords');
    const entries = Object.entries(records).filter(([date]) => date < firstDay)
      .sort(([a], [b]) => b.localeCompare(a));
    host.hidden = !entries.length;
    if (!entries.length) { host.replaceChildren(); return; }
    const details = document.createElement('details');
    details.open = !!host.querySelector('details[open]');
    const summary = document.createElement('summary');
    summary.textContent = '查看计划开始前的记录（' + entries.length + ' 天）';
    details.append(summary);
    const habitNames = {diet: '规律用餐', exercise: '完成运动计划', sleep: '按时休息', breaks: '久坐后起身'};
    const modeNames = {normal: '日常', busy: '忙碌', deadline: '极忙'};
    const mealLabels = {eaten: '已吃', skipped: '没吃'};
    for (const [date, row] of entries) {
      const heading = document.createElement('h3');
      heading.textContent = date;
      const lines = ['当天节奏　' + modeNames[row.mode]];
      for (const [key, label, unit] of [['weight', '体重', ' kg'], ['waist', '腰围', ' cm'], ['sleep', '睡眠', ' 小时']]) {
        if (row[key] !== null) lines.push(label + '　' + row[key] + unit);
      }
      if (row.breakfastStatus) lines.push('早餐　' + mealLabels[row.breakfastStatus]);
      if (row.dinnerStatus) lines.push('晚餐　' + mealLabels[row.dinnerStatus]);
      const completed = Object.keys(habitNames).filter(key => row.checks[key]).map(key => habitNames[key]);
      if (completed.length) lines.push('已打卡　' + completed.join('、'));
      if (row.meals) lines.push('实际饮食　' + row.meals);
      if (row.note) lines.push('当日笔记　' + row.note);
      const text = document.createElement('p');
      text.style.whiteSpace = 'pre-wrap';
      text.textContent = lines.join('\n');
      details.append(heading, text);
    }
    host.replaceChildren(details);
  }

  function renderTrends() {
    renderPriorRecords();
    calories?.renderHistory(records);
    if (calories) energy?.history(records, calories.summarize);
    if (session) refreshEnergy();
    chartPoints = buildSeries();
    const latest = chartPoints.at(-1);
    byId('latestWeight').textContent = latest ? latest.value.toFixed(1) : '—';
    byId('meanWeight').textContent = latest ? latest.mean.toFixed(1) : '—';
    byId('recordedDays').textContent = String(Object.keys(records).filter(inPeriod).length);
    const host = byId('weightChart');
    const wasOpen = !!host.querySelector('details[open]');
    const plot = document.createElement('div');
    plot.className = 'chart-plot';
    host.replaceChildren(plot);
    paintPlot(plot);
    if (!chartPoints.length) return;
    const details = document.createElement('details');
    details.className = 'chart-data';
    details.open = wasOpen;
    const summary = document.createElement('summary');
    summary.textContent = '查看 ' + chartPoints.length + ' 天的称重明细';
    const scroll = document.createElement('div');
    scroll.style.cssText = 'max-height:18rem;overflow:auto';
    const table = document.createElement('table');
    table.style.cssText = 'width:100%;text-align:left;font-variant-numeric:tabular-nums';
    const head = table.createTHead().insertRow();
    for (const label of ['日期', '体重 (kg)', '7 日均值 (kg)']) {
      const th = document.createElement('th'); th.scope = 'col'; th.textContent = label; head.append(th);
    }
    const body = table.createTBody();
    for (const p of [...chartPoints].reverse()) {
      const row = body.insertRow();
      for (const value of [p.date, p.value.toFixed(1), p.mean.toFixed(1)]) row.insertCell().textContent = value;
    }
    scroll.append(table);
    details.append(summary, scroll);
    host.append(details);
  }

  function bind() {
    const monthSelect = byId('calendarMonth');
    monthSelect.replaceChildren(...monthKeys.map(key => new Option(key.slice(0, 4) + ' 年 ' + Number(key.slice(5)) + ' 月', key)));
    monthSelect.addEventListener('change', () => selectMonth(monthSelect.value));
    for (const [id, step] of [['previousMonth', -1], ['nextMonth', 1]]) {
      byId(id).addEventListener('click', () => selectMonth(monthKeys[monthKeys.indexOf(session.date.slice(0, 7)) + step]));
    }
    byId('todayButton').addEventListener('click', () => { void selectDay(localToday()); });
    byId('calendarGrid').addEventListener('click', event => {
      const button = event.target.closest('button[data-date]');
      if (button && !button.disabled) void selectDay(button.dataset.date);
    });
    [...fields, ...checks].forEach(el => { el.addEventListener('input', () => {
      if (['mealNote','restingKcal','activeKcal'].includes(el.id) && byId('energyComplete')) byId('energyComplete').checked = false;
      edited();
      refreshEnergy();
    }); });
    byId('mealNote').addEventListener('input', () => calories?.render(byId('mealNote').value));
    form.addEventListener('submit', event => { event.preventDefault(); void saveDraft(true); });
    for (const [id, format] of [['exportCsv', 'csv'], ['exportJson', 'json']]) {
      byId(id).addEventListener('click', async () => {
        try {
          if (!(await saveDraft(true)) || session.dirty) {
            feedback('backupStatus', '当前记录仍待保存，请检查后再导出。', true);
            return;
          }
          db.exportFile(format);
          feedback('backupStatus', '已生成 ' + format.toUpperCase() + ' 文件。');
        } catch (error) { feedback('backupStatus', error.message, true); }
      });
    }
    const fileInput = byId('importFile');
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files[0];
      if (!file) return;
      fileInput.value = '';
      try {
        if (!(await saveDraft(true)) || session.dirty) {
          feedback('backupStatus', '当前记录仍待保存，请检查后再导入。', true);
          return;
        }
        const result = await db.importFile(file, overlap => window.confirm('有 ' + overlap + ' 天已有记录。是否用文件中的整日记录覆盖这些日期？'));
        if (result.cancelled) { feedback('backupStatus', '已取消导入。'); return; }
        records = db.read();
        if (!session.dirty) openDay(session.date);
        else renderCalendar();
        renderTrends();
        feedback('backupStatus', '已导入 ' + result.count + ' 天的记录。');
      } catch (error) { feedback('backupStatus', error.message, true); }
    });
    window.addEventListener('storage', event => {
      if (event.key !== null && event.key !== db.storageKey) return;
      try {
        records = db.read();
        if (!session.dirty) openDay(session.date);
        else renderCalendar();
        renderTrends();
      } catch (error) { feedback('status', error.message, true); }
    });
    window.addEventListener('beforeunload', event => {
      if (session?.dirty) { event.preventDefault(); event.returnValue = ''; }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && session?.dirty) void saveDraft();
    });
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(() => {
        const plot = byId('weightChart').querySelector('.chart-plot');
        if (plot && Math.max(248, Math.floor(plot.clientWidth)) !== chartWidth) paintPlot(plot);
      });
      observer.observe(byId('weightChart'));
    }
  }

  window.SlowlyApp = Object.freeze({
    async switchAccount(id) {
      if (id === db.accountId) return true;
      form.inert = true;
      try {
        if (!(await saveDraft(true)) || session.dirty) return false;
        db.useAccount(id);
        records = db.read();
        openDay(session.date);
        renderTrends();
        return true;
      } finally { form.inert = false; }
    },
    async flush() { return (await saveDraft()) && !session.dirty; },
    refresh() {
      records = db.read();
      if (!session.dirty) openDay(session.date);
      else renderCalendar();
      renderTrends();
    }
  });

  let loadError;
  try { records = db.read(); } catch (error) { loadError = error.message; }
  bind();
  openDay(clampDay(localToday()));
  renderTrends();
  if (loadError) feedback('status', loadError, true);
})();
