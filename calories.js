(() => {
  'use strict';
  // Rounded reference values and assumed household portions, not measured recipes.
  // References for the estimation method: China NHC WS/T 554-2017 and food
  // exchange tables; USDA FoodData Central. Mixed dishes are rough presets.
  // [aliases, kcal/100g (or 100ml for drinks), default unit, edible g/ml, optional other portions]
  const foods = [
    ['米饭|白米饭|大米饭|熟米饭|糙米饭',120,'碗',150],
    ['馒头|白馒头|花卷',225,'个',80], ['肉包|肉包子|包子|猪肉包',240,'个',80],
    ['菜包|素包子|菜包子',190,'个',80], ['水饺|饺子|蒸饺',220,'个',25,{'份':250}],
    ['锅贴|煎饺',260,'个',25,{'份':200}], ['小笼包',240,'个',30,{'笼':180}],
    ['面条|白面条|煮面条|熟面条',130,'碗',200], ['牛肉面|牛肉拉面|兰州拉面|拉面',125,'碗',450],
    ['炸酱面',190,'碗',350], ['拌面|凉面|葱油拌面',200,'碗',300], ['汤面|清汤面',95,'碗',400],
    ['方便面|泡面|速食面',450,'包',100,{'袋':100}], ['米粉|米线|汤米线',105,'碗',400],
    ['炒饭|蛋炒饭|扬州炒饭',180,'份',300,{'碗':250}], ['炒面|炒米粉',190,'份',300,{'碗':250}],
    ['粥|白粥|米粥|小米粥',50,'碗',250], ['皮蛋瘦肉粥',75,'碗',300],
    ['面包|全麦面包|吐司|全麦吐司|白吐司',260,'片',30], ['三明治',240,'个',150],
    ['煎饼果子|煎饼',240,'个',180,{'份':180}], ['油条',390,'根',50], ['烧饼',300,'个',80],
    ['燕麦|燕麦片|干燕麦',375,'份',40], ['燕麦粥',70,'碗',250],
    ['玉米|煮玉米|甜玉米',95,'根',120], ['红薯|地瓜|烤红薯|蒸红薯',90,'个',150,{'根':150}],
    ['土豆|马铃薯|煮土豆',85,'个',150], ['薯条',310,'份',100],
    ['鸡蛋|水煮蛋|煮鸡蛋|茶叶蛋|水煮鸡蛋',150,'个',50], ['煎蛋|荷包蛋|煎鸡蛋',200,'个',55],
    ['鸡胸肉|熟鸡胸肉|水煮鸡胸肉|烤鸡胸肉',165,'份',100,{'块':100}],
    ['鸡腿|鸡腿肉|烤鸡腿',210,'个',100,{'只':100}], ['鸡翅|烤鸡翅',250,'个',40,{'只':40}],
    ['炸鸡|炸鸡块',285,'块',80,{'份':150}], ['牛肉|熟牛肉|瘦牛肉|卤牛肉',200,'份',100,{'块':100}],
    ['猪瘦肉|瘦肉|猪肉',210,'份',100], ['五花肉|红烧肉',450,'份',100,{'块':30}],
    ['羊肉|熟羊肉',240,'份',100], ['鱼肉|清蒸鱼|鱼',125,'份',100],
    ['虾|虾仁|水煮虾',100,'份',100,{'只':10,'个':10}], ['三文鱼|鲑鱼',205,'份',100],
    ['豆腐|嫩豆腐',80,'份',100,{'块':100}], ['豆干|豆腐干',155,'块',40,{'份':100}],
    ['西红柿炒鸡蛋|番茄炒蛋|番茄炒鸡蛋|西红柿炒蛋',125,'份',200],
    ['宫保鸡丁',180,'份',200], ['鱼香肉丝',185,'份',200], ['麻婆豆腐',135,'份',200],
    ['青椒肉丝',155,'份',200], ['黄焖鸡',175,'份',250], ['咖喱鸡肉饭|咖喱饭',165,'份',400],
    ['盖饭|盖浇饭|鸡腿饭|便当',160,'份',400], ['汉堡|鸡肉汉堡|牛肉汉堡',255,'个',180],
    ['披萨|比萨',270,'片',110], ['寿司',150,'个',35,{'份':200}],
    ['麻辣烫',110,'份',450,{'碗':450}], ['火锅',null,'份',null], ['沙拉|蔬菜沙拉',65,'份',200],
    ['生菜|白菜|菠菜|青菜|小白菜|油麦菜',22,'份',100], ['西兰花|花椰菜',35,'份',100],
    ['黄瓜',16,'根',150,{'个':150}], ['番茄|西红柿',20,'个',150], ['胡萝卜',40,'根',100],
    ['炒青菜|炒蔬菜|炒西兰花|清炒青菜',75,'份',150,{'盘':200}],
    ['苹果',52,'个',180], ['香蕉',89,'根',120,{'个':120}], ['橙子|橘子|橙|桔子',47,'个',150],
    ['梨|梨子',57,'个',180], ['猕猴桃|奇异果',61,'个',80], ['草莓',32,'份',150,{'个':20}],
    ['葡萄',69,'份',150,{'颗':5}], ['西瓜',30,'块',200,{'份':200}], ['芒果',60,'个',200],
    ['坚果|混合坚果',600,'份',25,{'把':25}], ['花生',570,'份',25,{'把':25}],
    ['巧克力',550,'块',20], ['饼干|曲奇',470,'块',10,{'片':10,'包':40}],
    ['蛋糕|奶油蛋糕',340,'块',100,{'片':100}], ['冰淇淋|冰激凌|雪糕',210,'个',80,{'根':80,'球':60}],
    ['牛奶|纯牛奶|全脂牛奶',62,'杯',250,{'盒':250,'瓶':250}], ['低脂牛奶',46,'杯',250,{'盒':250,'瓶':250}],
    ['脱脂牛奶',35,'杯',250,{'盒':250}], ['无糖豆浆|豆浆',35,'杯',250,{'瓶':250}],
    ['甜豆浆',55,'杯',250,{'瓶':250}], ['酸奶',90,'杯',150,{'盒':150,'瓶':200}],
    ['无糖酸奶|原味无糖酸奶',65,'杯',150,{'盒':150,'瓶':200}],
    ['奶茶|珍珠奶茶',85,'杯',500,{'瓶':500}], ['拿铁|拿铁咖啡',55,'杯',300],
    ['美式|美式咖啡|黑咖啡|无糖咖啡',2,'杯',250], ['咖啡',null,'杯',null],
    ['可乐|雪碧|汽水',42,'瓶',500,{'罐':330,'杯':250}], ['无糖可乐|零度可乐|无糖汽水',0,'瓶',500,{'罐':330,'杯':250}],
    ['果汁|橙汁|苹果汁',45,'杯',250,{'瓶':330}], ['水|白水|矿泉水|纯净水|无糖茶|茶水',0,'杯',250,{'瓶':500}],
    ['食用油|橄榄油|植物油',900,'勺',10,{'汤匙':13,'茶匙':5}], ['白糖|糖',400,'勺',5],
    ['蛋白粉',400,'勺',30], ['牛肉干',410,'份',30], ['泡芙',320,'个',50]
  ];
  const dict = new Map();
  for (const [aliases, density, unit, grams, other = {}] of foods) {
    const item = {density, unit, grams, portions:{[unit]:grams, ...other}};
    for (const alias of aliases.split('|')) dict.set(alias,item);
  }
  const numberPattern = '(?:\\d+(?:\\.\\d+)?|[零〇一二两俩三四五六七八九十百半]+)';
  const unitPattern = '(?:千克|公斤|毫升|汤匙|茶匙|kg|ml|克|斤|两|g|升|l|碗|份|个|只|根|块|片|杯|瓶|盒|罐|包|袋|盘|笼|颗|把|勺|球)';
  const before = new RegExp('^('+numberPattern+')('+unitPattern+')(.+)$','i');
  const after = new RegExp('^(.+?)('+numberPattern+')('+unitPattern+')$','i');
  const cn = {'零':0,'〇':0,'一':1,'二':2,'两':2,'俩':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9};
  function quantity(s) {
    if (/^\d/.test(s)) return Number(s);
    if (s === '半') return 0.5;
    if (Object.prototype.hasOwnProperty.call(cn,s)) return cn[s];
    let total = 0, current = 0;
    for (const ch of s) {
      if (ch === '十' || ch === '百') { total += (current || 1) * (ch === '十' ? 10 : 100); current = 0; }
      else if (Object.prototype.hasOwnProperty.call(cn,ch)) current = cn[ch];
      else return NaN;
    }
    return total + current;
  }
  const autoSuffix = /[ \t]*〔估算:\d+ kcal〕/g;
  const strip = text => String(text || '').replace(autoSuffix,'');
  const split = text => strip(text).split(/[\r\n、，,；;]+/).map(s => s.trim()).filter(Boolean);
  function estimate(input) {
    const original = String(input).trim();
    const clean = original.normalize('NFKC').trim();
    const manual = clean.match(/^(.+?)[ \t]*[=＝][ \t]*(\d+(?:\.\d+)?)[ \t]*(?:kcal|千卡|大卡|卡路里)?$/i);
    if (manual && Number(manual[2]) <= 50000) {
      return {label:manual[1].trim(), kcal:Math.round(Number(manual[2])), detail:'手动填写', manual:true};
    }
    const raw = clean.toLowerCase().replace(/^(?:早餐|午餐|晚餐|加餐|夜宵|零食|饮料)[:：]\s*/,'').replace(/\s+/g,'');
    let name = raw, count = 1, unit = null;
    if (!dict.has(raw)) {
      let match = raw.match(after);
      if (match && dict.has(match[1])) { name = match[1]; count = quantity(match[2]); unit = match[3]; }
      else {
        match = raw.match(before);
        if (match && dict.has(match[3])) { name = match[3]; count = quantity(match[1]); unit = match[2]; }
      }
    }
    const food = dict.get(name);
    if (!food || food.density === null || !Number.isFinite(count) || count <= 0) {
      return {label:original,kcal:null,detail:'未识别或配方不明确，请补充分量或手动填写热量'};
    }
    const chosen = unit || food.unit;
    const weights = {g:1,'克':1,kg:1000,'千克':1000,'公斤':1000,'斤':500,'两':50,ml:1,'毫升':1,l:1000,'升':1000};
    const grams = count * (weights[chosen] ?? food.portions[chosen]);
    if (!Number.isFinite(grams) || grams <= 0 || grams > 20000) return {label:original,kcal:null,detail:'分量单位不适用，请改用克、毫升或手动热量'};
    const volume = /^(ml|毫升|l|升)$/.test(chosen) || ['杯','瓶','罐','盒'].includes(chosen) && /牛奶|豆浆|酸奶|茶|咖啡|拿铁|可乐|汽水|果汁|水|雪碧|美式/.test(name);
    const measured = /^(g|克|kg|千克|公斤|斤|两|ml|毫升|l|升)$/.test(chosen);
    const detail = (unit ? '' : '未写分量，按1'+chosen+'；') + (measured?'按所填分量':'假定约'+Math.round(grams)+(volume?' ml':' g')) + '；参考值';
    return {label:original,kcal:Math.round(grams*food.density/100),detail};
  }
  function summarize(text) {
    const items = split(text).map(estimate);
    const known = items.filter(item=>item.kcal!==null);
    return {items,total:known.reduce((sum,item)=>sum+item.kcal,0),unknown:items.length-known.length,known:known.length};
  }
  function serialize(text) {
    return strip(text).replace(/[^\r\n、，,；;]+/g, segment => {
      if (!segment.trim()) return segment;
      const item = estimate(segment);
      if (item.kcal === null || item.manual) return segment;
      return segment.trimEnd()+' 〔估算:'+item.kcal+' kcal〕'+segment.slice(segment.trimEnd().length);
    });
  }
  function render(text) {
    const total = document.getElementById('calorieTotal');
    const info = document.getElementById('calorieInfo');
    const list = document.getElementById('calorieItems');
    if (!total || !info || !list) return;
    const result = summarize(text);
    total.textContent = result.known ? result.total.toLocaleString('zh-CN') : '—';
    info.textContent = !result.items.length ? '填写食物后自动估算' : result.unknown ? '已估算部分 · '+result.unknown+' 项待补充，未计入合计' : '已估算 '+result.known+' 项 · 仅供参考';
    const nodes = result.items.map(item=>{
      const li = document.createElement('li');
      const left = document.createElement('div');
      const name = document.createElement('strong'); name.textContent = item.label;
      const note = document.createElement('small'); note.textContent = item.detail;
      left.append(name,note);
      const value = document.createElement('span');
      value.textContent = item.kcal===null?'待补充':(item.manual?'':'约 ')+item.kcal+' kcal';
      if (item.kcal===null) value.className='calorie-pending';
      li.append(left,value);
      return li;
    });
    list.replaceChildren(...nodes);
  }
  function renderHistory(records) {
    const host = document.getElementById('calorieHistory');
    if (!host) return;
    const entries = Object.entries(records).filter(([date,r])=>date>='2027-01-01' && date<='2027-12-31' && r.meals?.trim()).sort(([a],[b])=>b.localeCompare(a));
    if (!entries.length) {host.textContent='暂无饮食记录';return;}
    const table = document.createElement('table');
    const head = table.createTHead().insertRow();
    for (const label of ['日期','已估算摄入 (kcal)','估算情况']) {const th=document.createElement('th');th.textContent=label;th.scope='col';head.append(th);}
    const body=table.createTBody();
    for(const [date,r] of entries) {
      const s=summarize(r.meals);
      const row=body.insertRow();
      for(const value of [date,s.known?'约 '+s.total.toLocaleString('zh-CN'):'—',s.unknown?s.unknown+' 项待补充':'已估算 '+s.known+' 项']) row.insertCell().textContent=value;
    }
    host.replaceChildren(table);
  }
  window.SlowlyCalories = Object.freeze({strip,estimate,summarize,serialize,render,renderHistory});
})();
