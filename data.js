/* The same versioned format is used for local storage and JSON backups. */
(() => {
  'use strict';
  const legacyStart = '2026-12-09';
  const legacyEnd = '2027-12-08';
  const previousStart = '2026-12-11';
  const previousEnd = '2027-12-10';
  const start = '2027-01-01';
  const end = '2027-12-31';
  // Keep the existing browser key so earlier records retain their original dates.
  const storageKey = 'slowly-365:2026-12-09:v1';
  let accountId = null;
  const keyFor = id => id ? storageKey + ':account:' + id : storageKey;
  const activeKey = () => keyFor(accountId);
  const format = 'slowly-365';
  const modes = { normal: '正常', busy: '忙碌', deadline: '极忙' };
  const mealLabels = { '': '未记录', eaten: '已吃', skipped: '未吃' };
  const legacyHeaders = ['日期', '体重(kg)', '腰围(cm)', '睡眠(h)', '计划模式',
    '饮食打卡', '运动打卡', '睡眠打卡', '久坐管理打卡', '实际饮食', '备注'];
  const previousHeaders = [...legacyHeaders, '早餐状态', '晚餐状态'];
  const energyHeaders = ['静息消耗(kcal)', '活动消耗(kcal)', '全天记录完整'];
  const energyKeys = ['restingKcal', 'activeKcal', 'energyComplete'];
  const headers = [...previousHeaders, ...energyHeaders];
  const checkKeys = ['diet', 'exercise', 'sleep', 'breaks'];
  const fail = message => { throw new Error(message); };
  const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

  function blank() {
    return { weight: null, waist: null, sleep: null, mode: 'normal', meals: '', note: '',
      breakfastStatus: '', dinnerStatus: '', restingKcal: null, activeKcal: null, energyComplete: false,
      checks: { diet: false, exercise: false, sleep: false, breaks: false } };
  }

  function validDate(date) {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < legacyStart || date > end) {
      return false;
    }
    const time = Date.parse(date + 'T00:00:00Z');
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date;
  }

  function validate(date, record) {
    if (!validDate(date)) fail('日期须在 ' + legacyStart + ' 至 ' + end + ' 之间，且为有效日期。');
    if (!isObject(record) || !isObject(record.checks)) fail(date + ' 的记录格式不完整。');
    for (const [key, name, min, max] of [
      ['weight', '体重', 0.1, Infinity], ['waist', '腰围', 0.1, Infinity], ['sleep', '睡眠时长', 0, 24]
    ]) {
      const number = record[key];
      if (number !== null && (!Number.isFinite(number) || number < min || number > max)) {
        fail(date + ' 的' + name + '数值无效。');
      }
    }
    if (!has(modes, record.mode) || typeof record.mode !== 'string') fail(date + ' 的计划模式无效。');
    if (typeof record.meals !== 'string' || typeof record.note !== 'string') fail(date + ' 的文字记录无效。');
    for (const status of [record.breakfastStatus, record.dinnerStatus]) {
      if (typeof status !== 'string' || !has(mealLabels, status)) fail(date + ' 的早餐或晚餐状态无效。');
    }
    const restingKcal = has(record, 'restingKcal') ? record.restingKcal : null;
    const activeKcal = has(record, 'activeKcal') ? record.activeKcal : null;
    const energyComplete = has(record, 'energyComplete') ? record.energyComplete : false;
    for (const [label, value] of [['静息消耗',restingKcal],['活动消耗',activeKcal]]) {
      if (value !== null && (!Number.isFinite(value) || value < 0 || value > 30000)) fail(date + ' 的' + label + '数值无效。');
    }
    if (typeof energyComplete !== 'boolean') fail(date + ' 的全天记录状态无效。');
    const checks = {};
    for (const key of checkKeys) {
      if (typeof record.checks[key] !== 'boolean') fail(date + ' 的打卡值无效。');
      checks[key] = record.checks[key];
    }
    return { weight: record.weight, waist: record.waist, sleep: record.sleep, mode: record.mode,
      meals: record.meals, note: record.note, breakfastStatus: record.breakfastStatus,
      dinnerStatus: record.dinnerStatus, restingKcal, activeKcal, energyComplete, checks };
  }

  function recordsFromRows(rows, legacy) {
    const records = {};
    const missingEnergy = {};
    for (const row of rows) {
      if (!isObject(row)) fail('备份中有一条记录格式无效。');
      if (legacy && row.date > legacyEnd) fail('旧版计划中的日期不能晚于 ' + legacyEnd + '。');
      const record = validate(row.date, legacy ? { ...row, breakfastStatus: '', dinnerStatus: '' } : row);
      if (has(records, row.date)) fail('文件中日期重复：' + row.date + '。请每个日期保留一行。');
      records[row.date] = record;
      missingEnergy[row.date] = energyKeys.filter(key => !has(row, key));
    }
    return { records, legacy, missingEnergy };
  }

  function pack(records) {
    return { format, version: 3, start, end, records: Object.keys(records).sort()
      .map(date => ({ date, ...records[date] })) };
  }

  function unpack(source) {
    let backup;
    try { backup = JSON.parse(source); }
    catch { fail('JSON 内容无法解析。请使用完整的备份文件。'); }
    if (!isObject(backup) || backup.format !== format || !Array.isArray(backup.records)) {
      fail('请选择本计划导出的 JSON 备份。');
    }
    const legacy = backup.version === 1 && backup.start === legacyStart && backup.end === legacyEnd;
    const current = [2,3].includes(backup.version) && backup.start === start && backup.end === end;
    const previous = backup.version === 2 && backup.start === previousStart && backup.end === previousEnd;
    if (!legacy && !current && !previous) {
      fail('备份版本或计划日期不匹配。');
    }
    return recordsFromRows(backup.records, legacy);
  }

  function readState(key = activeKey()) {
    let source;
    try { source = window.localStorage.getItem(key); }
    catch { fail('无法读取本机数据，请在允许网站存储的浏览器中打开。'); }
    if (source === null) return {records: {}, base: {}};
    try {
      const parsed = JSON.parse(source);
      const records = unpack(source).records;
      const base = parsed.cloudBase ? recordsFromRows(parsed.cloudBase, false).records : {};
      return {records, base};
    } catch { fail('本机记录格式异常，已保留原始数据。'); }
  }

  function read() { return readState().records; }

  function writeState(key, records, base) {
    const encoded = JSON.stringify({...pack(records), ...(key === storageKey ? {} : {cloudBase: pack(base).records})});
    try { window.localStorage.setItem(key, encoded); }
    catch { fail('未能保存，请检查浏览器存储权限和可用空间。'); }
  }

  function write(records) {
    const key = activeKey();
    writeState(key, records, readState(key).base);
    window.dispatchEvent(new Event('slowly:local-write'));
  }

  let localLock = Promise.resolve();
  async function withWriteLock(action, key = activeKey()) {
    const locks = window.navigator?.locks;
    if (locks) return locks.request(key, action);
    const next = localLock.then(action, action);
    localLock = next.catch(() => {});
    return next;
  }

  function normalizeMap(map) {
    if (!isObject(map)) fail('云端记录格式无效。');
    const records = {};
    for (const [date, value] of Object.entries(map)) {
      setDay(records, date, validate(date, value));
    }
    return records;
  }

  function useAccount(id) {
    if (id !== null && !/^[0-9a-f-]{36}$/i.test(id)) fail('账户标识无效。');
    readState(keyFor(id));
    accountId = id;
  }

  function cloudState() {
    return readState();
  }

  async function syncWith(id, action) {
    const key = keyFor(id);
    if (accountId !== id) fail('当前账户已切换。');
    return withWriteLock(async () => {
      if (accountId !== id) fail('当前账户已切换。');
      const current = readState(key);
      const next = await action(current.records, current.base);
      if (accountId !== id) fail('当前账户已切换。');
      // Never overwrite a concurrent edit in a browser without Web Locks.
      const latest = readState(key);
      if (!same(current, latest)) fail('本机记录有新更改，请再次同步。');
      const records = normalizeMap(next);
      writeState(key, records, records);
    }, key);
  }

  async function importGuest(id, merge) {
    const key = keyFor(id);
    return withWriteLock(() => {
      if (accountId !== id) fail('当前账户已切换。');
      const current = readState(key);
      const guest = readState(storageKey).records;
      const next = normalizeMap(merge(current.records, guest));
      writeState(key, next, current.base);
      window.dispatchEvent(new Event('slowly:local-write'));
      return Object.keys(guest).length;
    }, key);
  }

  function same(left, right) {
    return JSON.stringify(left) === JSON.stringify(right);
  }

  function setDay(records, date, value) {
    if (same(value, blank())) delete records[date];
    else records[date] = value;
  }

  async function save(date, record, originalRecord) {
    const value = validate(date, record);
    const original = originalRecord == null ? undefined : validate(date, originalRecord);
    return withWriteLock(() => {
      const records = read();
      const current = records[date] || blank();
      if (same(current, value)) return;
      if (original && !same(current, original)) {
        fail('这一天的记录已在另一页面更改，请重新载入后核对。');
      }
      setDay(records, date, value);
      write(records);
    });
  }

  // Quote formula-like spreadsheet cells. Escape literal leading apostrophes as well
  // so notes such as "'=abc" survive an export followed by an import unchanged.
  const formulaLike = /^(?:[\t\r\n]|\s*[=+@\-＝＋＠－])/u;
  function safeText(text) {
    return text.startsWith("'") || formulaLike.test(text) ? "'" + text : text;
  }
  function restoreText(text) {
    if (!text.startsWith("'")) return text;
    const tail = text.slice(1);
    return tail.startsWith("'") || formulaLike.test(tail) ? tail : text;
  }

  function csvCell(value) {
    const text = value == null ? '' : String(value);
    return '"' + text.replace(/"/g, '""') + '"';
  }

  function encodeCSV(records) {
    const rows = [headers];
    for (const date of Object.keys(records).sort()) {
      const r = records[date];
      rows.push([date, r.weight, r.waist, r.sleep, modes[r.mode], ...checkKeys.map(key => Number(r.checks[key])),
        safeText(r.meals), safeText(r.note), mealLabels[r.breakfastStatus], mealLabels[r.dinnerStatus],
        r.restingKcal, r.activeKcal, Number(r.energyComplete)]);
    }
    return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }

  function splitCSV(source) {
    const rows = [];
    let row = [], field = '', quoted = false, closed = false;
    for (let i = 0; i < source.length; i++) {
      const ch = source[i];
      if (quoted) {
        if (ch !== '"') field += ch;
        else if (source[i + 1] === '"') { field += '"'; i++; }
        else { quoted = false; closed = true; }
      } else if (ch === ',') {
        row.push(field); field = ''; closed = false;
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && source[i + 1] === '\n') i++;
        row.push(field);
        if (row.length !== 1 || row[0] !== '') rows.push(row);
        row = []; field = ''; closed = false;
      } else if (ch === '"' && !field && !closed) {
        quoted = true;
      } else {
        if (ch === '"' || closed) fail('CSV 引号格式无效。');
        field += ch;
      }
    }
    if (quoted) fail('CSV 中有未闭合的引号。');
    if (row.length || field || closed) { row.push(field); rows.push(row); }
    return rows;
  }

  function csvNumber(cell) {
    const text = cell.trim();
    if (text === '') return null;
    // Accept ordinary decimal and scientific notation but reject hex and Infinity.
    return /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text) ? Number(text) : NaN;
  }

  function decodeCSV(source) {
    const [heading, ...rows] = splitCSV(source);
    const legacy = heading?.length === legacyHeaders.length;
    const hasEnergy = heading?.length === headers.length;
    const columns = legacy ? legacyHeaders : hasEnergy ? headers : previousHeaders;
    if (!heading || heading.length !== columns.length || !columns.every(name => heading.includes(name))) {
      fail('CSV 表头不匹配，请保留本站导出的列名。');
    }
    const positions = columns.map(name => heading.indexOf(name));
    const parseMeal = label => Object.keys(mealLabels).find(key => mealLabels[key] === label);
    return recordsFromRows(rows.map((row, i) => {
      if (row.length !== columns.length) fail('CSV 第 ' + (i + 1) + ' 条记录的列数不正确。');
      const cells = positions.map(index => row[index]);
      const mode = Object.keys(modes).find(key => modes[key] === cells[4]);
      const checks = {};
      checkKeys.forEach((key, n) => {
        const checked = cells[5 + n];
        if (checked !== '1' && checked !== '0') fail('CSV 打卡列请填写 1 或 0。');
        checks[key] = checked === '1';
      });
      return { date: cells[0], weight: csvNumber(cells[1]), waist: csvNumber(cells[2]),
        sleep: csvNumber(cells[3]), mode, checks, meals: restoreText(cells[9]), note: restoreText(cells[10]),
        breakfastStatus: parseMeal(cells[11]), dinnerStatus: parseMeal(cells[12]),
        ...(hasEnergy ? {restingKcal: csvNumber(cells[13]), activeKcal: csvNumber(cells[14]),
          energyComplete: cells[15] === '1' ? true : cells[15] === '0' ? false : null} : {}) };
    }), legacy);
  }

  function exportFile(type) {
    if (type !== 'json' && type !== 'csv') fail('请选择 JSON 或 CSV 格式。');
    const records = read();
    const csv = type === 'csv';
    const output = csv ? encodeCSV(records) : JSON.stringify(pack(records), null, 2);
    const blob = new Blob([output], { type: csv ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    try {
      link.href = url;
      link.download = '慢慢变好-365天记录.' + type;
      document.body.append(link);
      link.click();
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }
  }

  async function importFile(file, confirmOverlap) {
    if (!file || !/\.(csv|json)$/i.test(file.name)) fail('请选择 CSV 或 JSON 文件。');
    let source;
    try { source = (await file.text()).replace(/^\uFEFF/, ''); }
    catch { fail('文件读取失败，请重新选择文件。'); }
    const { records: incoming, legacy, missingEnergy } = /\.csv$/i.test(file.name) ? decodeCSV(source) : unpack(source);
    const dates = Object.keys(incoming);
    const snapshot = read();
    if (legacy) {
      // The old format cannot express a meal status. Retain newer values on overlap.
      for (const date of dates) {
        if (snapshot[date]) {
          incoming[date].breakfastStatus = snapshot[date].breakfastStatus;
          incoming[date].dinnerStatus = snapshot[date].dinnerStatus;
        }
      }
    }
    for (const date of dates) {
      if (snapshot[date]) for (const key of missingEnergy[date] || []) incoming[date][key] = snapshot[date][key];
    }
    const overlap = dates.filter(date => has(snapshot, date) && !same(snapshot[date], incoming[date])).length;
    if (overlap && (!confirmOverlap || !await confirmOverlap(overlap))) {
      return { count: 0, overlap, cancelled: true };
    }
    return withWriteLock(() => {
      const current = read();
      for (const date of dates) {
        if (!same(current[date], snapshot[date]) && !same(current[date], incoming[date])) {
          fail('确认期间本机记录发生变化，请重新导入并核对日期。');
        }
        setDay(current, date, incoming[date]);
      }
      if (dates.length) write(current);
      return { count: dates.length, overlap, cancelled: false };
    });
  }

  window.SlowlyData = Object.freeze({ start, end, get storageKey() { return activeKey(); },
    get accountId() { return accountId; }, blank, read, save, exportFile, importFile,
    useAccount, cloudState, syncWith, normalizeMap, importGuest,
    guestCount: () => Object.keys(readState(storageKey).records).length });
})();
