(() => {
  'use strict';
  const db = window.SlowlyData;
  const app = window.SlowlyApp;
  const byId = id => document.getElementById(id);
  const status = byId('cloudStatus');
  const login = byId('cloudLogin');
  const panel = byId('cloudAccount');
  const syncButton = byId('cloudSync');
  const importButton = byId('cloudImport');
  const logout = byId('cloudLogout');
  const setStatus = (message, error = false) => {
    status.textContent = message;
    status.dataset.state = error ? 'error' : 'ok';
  };
  if (!window.supabase || !db || !app) {
    setStatus('云服务组件暂不可用，本机记录仍可使用。请联网后刷新。', true);
    return;
  }
  const client = window.supabase.createClient(
    'https://aoockhqyafpbabqhqihg.supabase.co',
    'sb_publishable_zXn-IXKrPO3blETcJhfg0g_ibBIo-r0',
    {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: false}}
  );
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const fields = {weight:'体重',waist:'腰围',sleep:'睡眠',mode:'当天节奏',meals:'实际饮食',note:'笔记',
    restingKcal:'Keep 静息消耗',activeKcal:'Keep 活动消耗',energyComplete:'全天记录完整',breakfastStatus:'早餐',dinnerStatus:'晚餐',diet:'规律用餐',exercise:'运动',breaks:'久坐管理'};
  const printable = v => v === null ? '未填写' : JSON.stringify(v);
  function mergeMaps(base, local, remote, interactive) {
    const result = {};
    const resolve = (date, key, l, r) => {
      if (!interactive) throw new Error('存在同一日期的不同记录，请点击「立即同步」选择保留哪一项。');
      const choice = window.prompt(date + ' · ' + (fields[key] || key) + ' 存在冲突。\n本机：' + printable(l) +
        '\n云端或导入来源：' + printable(r) + '\n输入 1 保留本机，输入 2 保留另一份；取消则暂停同步。');
      if (choice === '1') return l;
      if (choice === '2') return r;
      throw new Error('同步已暂停，两份记录均未覆盖。');
    };
    const mergeValue = (date, key, b, l, r) => {
      if (same(l,r)) return l;
      if (same(l,b)) return r;
      if (same(r,b)) return l;
      if (key === 'checks') {
        const merged = {};
        for (const k of Object.keys(b)) merged[k] = mergeValue(date,k,b[k],l[k],r[k]);
        return merged;
      }
      return resolve(date,key,l,r);
    };
    for (const date of [...new Set([...Object.keys(base),...Object.keys(local),...Object.keys(remote)])].sort()) {
      const b = base[date] || db.blank();
      const l = local[date] || db.blank();
      const r = remote[date] || db.blank();
      const merged = {};
      for (const k of Object.keys(b)) merged[k] = mergeValue(date,k,b[k],l[k],r[k]);
      if (!same(merged,db.blank())) result[date] = merged;
    }
    return db.normalizeMap(result);
  }
  const ordered = map => JSON.stringify(Object.keys(map).sort().map(date => [date,map[date]]));
  async function request(query) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await query.abortSignal(controller.signal);
      if (response.error) throw new Error(response.error.message || '云端请求失败');
      return response.data;
    } finally { clearTimeout(timer); }
  }
  let desired = null, active = null, busy = false, switching = false, ready = false, pendingTimer;
  const sameAccount = () => active && desired && active.id === desired.id && db.accountId === active.id;
  function buttons() {
    login.hidden = !!active;
    panel.hidden = !active;
    const locked = busy || switching || !ready;
    for (const el of login.querySelectorAll('input,button')) el.disabled = locked;
    syncButton.disabled = locked || !sameAccount();
    logout.disabled = locked;
    importButton.disabled = locked || !sameAccount();
    if (active) {
      byId('cloudEmailLabel').textContent = active.email || '已登录';
      try { importButton.hidden = db.guestCount() === 0; } catch { importButton.hidden = false; }
    }
  }
  function schedule(delay = 1000) {
    clearTimeout(pendingTimer);
    pendingTimer = setTimeout(() => { if (document.visibilityState !== 'hidden') void sync(false); }, delay);
  }
  async function reconcile() {
    if (busy || switching) return;
    const next = desired;
    if ((next?.id || null) === db.accountId && (next?.id || null) === (active?.id || null)) {
      ready = true; buttons(); return;
    }
    switching = true;
    buttons();
    try {
      if (!await app.switchAccount(next?.id || null)) {
        setStatus('请先保存当前表单，再刷新或重新登录；旧记录仍在本机。', true);
        return;
      }
      active = next;
      if (active) {
        setStatus('已登录，正在准备同步。');
      } else {
        setStatus('未登录：当前为本机独立记录，登录后可迁移。');
      }
    } catch (error) {
      setStatus(error.message || '账户切换失败。', true);
    } finally {
      switching = false; ready = true; buttons();
      if (sameAccount()) schedule(0);
      else if ((desired?.id || null) !== (next?.id || null)) setTimeout(() => void reconcile(),0);
    }
  }
  async function sync(interactive) {
    if (!sameAccount() || busy || switching) return false;
    if (!navigator.onLine) { setStatus('离线：记录仍保存在本机，联网后自动同步。'); return false; }
    const id = active.id;
    busy = true; buttons();
    setStatus('正在同步…');
    try {
      if (!await app.flush()) throw new Error('请先完成或保存当前记录再同步。');
      if (!sameAccount()) throw new Error('登录状态已变化，请重新同步。');
      await db.syncWith(id, async (local, base) => {
        const row = await request(client.from('journal_sync').select('records,revision').eq('user_id',id).maybeSingle());
        if (!sameAccount()) throw new Error('登录状态已变化。');
        const remote = db.normalizeMap(row?.records || {});
        const merged = mergeMaps(base,local,remote,interactive);
        if (ordered(remote) === ordered(merged)) return merged;
        if (!row) {
          await request(client.from('journal_sync').insert({user_id:id,records:merged,revision:1}).select('revision').single());
        } else {
          const changed = await request(client.from('journal_sync').update({records:merged,revision:Number(row.revision)+1,updated_at:new Date().toISOString()})
            .eq('user_id',id).eq('revision',row.revision).select('revision').maybeSingle());
          if (!changed) throw new Error('另一台设备刚更新了记录，请再次同步。');
        }
        return merged;
      });
      app.refresh();
      setStatus('已同步 · ' + new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}));
      return true;
    } catch (error) {
      setStatus('尚未同步：' + (error.message || '请检查网络') + '。本机记录已保留。',true);
      return false;
    } finally {
      busy = false; buttons();
      if ((desired?.id || null) !== (active?.id || null)) setTimeout(() => void reconcile(),0);
    }
  }
  login.addEventListener('submit',async event => {
    event.preventDefault();
    if (busy || switching) return;
    busy = true; buttons(); setStatus('正在登录…');
    try {
      const {data,error} = await client.auth.signInWithPassword({email:byId('cloudEmail').value.trim(),password:byId('cloudPassword').value});
      if (error) throw error;
      desired = data.session?.user || null;
    } catch (error) {
      setStatus('登录失败：请检查邮箱、密码及是否已创建账户。',true);
    } finally {
      byId('cloudPassword').value = '';
      busy = false; buttons(); if (desired) void reconcile();
    }
  });
  syncButton.addEventListener('click',() => void sync(true));
  importButton.addEventListener('click',async () => {
    if (!sameAccount() || busy || switching) return;
    if (!window.confirm('将这台设备中未登录时保存的历史记录复制到当前云账户？原记录不会删除。')) return;
    const id = active.id;
    busy = true; buttons();
    try {
      if (!await app.flush()) throw new Error('请先保存当前记录。');
      const count = await db.importGuest(id,(local,guest) => mergeMaps({},local,guest,true));
      app.refresh();
      setStatus('已复制 ' + count + ' 天本机历史记录，等待同步。');
    } catch (error) {
      setStatus(error.message || '迁移未完成。',true);
      return;
    } finally { busy = false; buttons(); }
    await sync(true);
  });
  logout.addEventListener('click',async () => {
    if (!sameAccount() || busy || switching) return;
    busy = true; buttons();
    try {
      if (!await app.flush()) throw new Error('请先保存当前记录。');
      const state = db.cloudState();
      if (ordered(state.records) !== ordered(state.base) && !window.confirm('有尚未同步的本机记录。退出后仍保留在此账户缓存，下次登录可继续同步。确定退出？')) return;
      const {error} = await client.auth.signOut({scope:'local'});
      if (error) throw error;
      desired = null;
    } catch(error) {
      setStatus(error.message || '退出失败。',true);
    } finally { busy = false; buttons(); void reconcile(); }
  });
  client.auth.onAuthStateChange((_event,session) => {
    desired = session?.user || null;
    setTimeout(() => void reconcile(),0);
  });
  window.addEventListener('slowly:local-write',() => { if (sameAccount()) schedule(); });
  window.addEventListener('online',() => schedule(0));
  window.addEventListener('offline',() => { if (active) setStatus('离线：本机记录保留，联网后继续同步。'); });
  window.addEventListener('focus',() => schedule(100));
  document.addEventListener('visibilitychange',() => { if (document.visibilityState === 'visible') schedule(100); });
  setInterval(() => { if (document.visibilityState === 'visible' && sameAccount()) void sync(false); },20000);
  buttons();
})();
