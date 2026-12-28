(() => {
  'use strict';
  const goal = 60;
  const kcalPerKg = 7700;
  const number = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 30000;
  const fmt = v => v === null ? '—' : Math.round(v).toLocaleString('zh-CN');
  function calculate(record, weight, food) {
    const intake = food.known > 0 ? food.total : null;
    const spent = number(record.restingKcal) && number(record.activeKcal) ? record.restingKcal + record.activeKcal : null;
    const gap = intake !== null && spent !== null && food.unknown === 0 ? spent - intake : null;
    const complete = !!record.energyComplete && food.known > 0 && !food.unknown && spent !== null;
    let days = null, message;
    const caution = gap !== null && (gap > 1000 || intake < 1500);
    if (!Number.isFinite(weight) || weight <= 0) message = '请先填写当日或此前的体重。';
    else if (weight <= goal) {
      days = 0;
      message = '记录体重已达到或低于 60 kg；无需继续减重外推。';
    }
    else if (gap === null) message = '缺少摄入、消耗或食物热量数据，无法确定热量缺口。';
    else if (gap <= 0) message = '当前热量收支下，没有有限的理论减重天数。';
    else {
      const estimate = Math.ceil((weight-goal)*kcalPerKg/gap);
      if (Number.isFinite(estimate)) days = estimate;
      message = (complete ? '' : '尚未确认全天数据，以下为当前记录的暂估。') +
        (caution ? '此数值仅为静态能量的数学换算；本日缺口较大或摄入偏低，不代表可持续或安全的减重速度，不宜据此安排饮食。' :
          '假设每天保持相同缺口的静态估算，不是实际达标期限。');
    }
    return {intake,spent,gap,complete,days,message,caution};
  }
  function render(record, date, weight, weightDate, food) {
    const $ = id => document.getElementById(id);
    if (!$('energyIntake')) return;
    const r = calculate(record, weight, food);
    $('energyIntake').textContent = fmt(r.intake);
    $('energySpent').textContent = fmt(r.spent);
    $('energyGap').textContent = r.gap===null?'—':(r.gap>0?'+':r.gap<0?'−':'')+fmt(Math.abs(r.gap));
    $('energyGapLabel').textContent = r.gap===null ? '待补全饮食与消耗' : (r.gap>0?'热量缺口':r.gap<0?'热量盈余':'收支平衡')+(r.complete?' · 估算':' · 暂估');
    $('energyDetail').textContent = food.unknown ? '还有 '+food.unknown+' 项食物待估算，暂不计算缺口。' : r.complete ? '已标记全天记录完整；所有数值仍为估算。' : '当天数据尚未确认完整，合计为当前已录入数值。';
    $('goalWeightBasis').textContent = Number.isFinite(weight)&&weight>0 ? '体重依据：'+weight.toFixed(1)+' kg（'+weightDate+'）' : '尚无有效体重记录';
    $('goalDays').textContent = r.days===null?'—':r.days.toLocaleString('zh-CN')+' 天';
    $('goalMessage').textContent = r.message;
    const goalDate = r.days===null || r.days===0 || !r.complete || r.caution ? null : new Date(Date.parse(date+'T00:00:00Z')+r.days*86400000);
    $('goalDate').textContent = goalDate && Number.isFinite(goalDate.getTime()) && goalDate.getUTCFullYear()<=9999 ? '理论日期：'+goalDate.toISOString().slice(0,10) : '';
  }
  function history(records, summarize) {
    const host = document.getElementById('energyHistory');
    if (!host) return;
    const rows = Object.entries(records).filter(([date,r]) => date>='2027-01-01' && date<='2027-12-31' &&
      (r.meals?.trim() || r.restingKcal!==null || r.activeKcal!==null)).sort(([a],[b])=>b.localeCompare(a));
    if (!rows.length) {host.textContent='暂无能量记录';return;}
    const t=document.createElement('table'), h=t.createTHead().insertRow();
    for(const name of ['日期','摄入','静息','活动','总消耗','缺口 / 盈余','状态']) {
      const th=document.createElement('th');th.textContent=name;th.scope='col';h.append(th);
    }
    const body=t.createTBody();
    for(const [date,r] of rows) {
      const e=calculate(r,null,summarize(r.meals)), row=body.insertRow();
      const gap=e.gap===null?'—':e.gap>0?'+'+fmt(e.gap):e.gap<0?'−'+fmt(-e.gap):'0';
      for(const value of [date,fmt(e.intake),fmt(r.restingKcal),fmt(r.activeKcal),fmt(e.spent),gap,e.complete?'已确认':'未完整']) row.insertCell().textContent=value;
    }
    host.replaceChildren(t);
  }
  window.SlowlyEnergy=Object.freeze({calculate,render,history});
})();
