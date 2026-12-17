// v0.2.0 护栏: 终端配色主题(只换颜色令牌) + 趋势线(折线, 可单独出图也可叠加到柱状图)。
//   纪律: ① 主题不改结构 —— 主题 CSS 块里只允许出现颜色令牌;
//         ② 趋势线默认不出现 —— 不写 trend / +trend 时, chart / report 的输出与以前逐字一致;
//         ③ 折线是**累计口径**(与柱高的每桶口径不同), 输出里必须写明, 且累计值 = 桶金额累加。
import fs from "node:fs";
import { loadApp } from "./app.mjs";
import { HTML_PATH, README_PATH } from "./env.mjs";

const html = fs.readFileSync(HTML_PATH, "utf8");
const readme = fs.readFileSync(README_PATH, "utf8");
const jsIdx = html.indexOf("<script>");
const js = html.slice(jsIdx);
const jsCode = js.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^[ \t]*\/\/.*$/gm, "");

let pass = 0; const fails = [];
function ok(name, cond, detail){ if(cond) pass++; else fails.push(name + (detail!==undefined? ("  >> " + detail) : "")); }
function eq(name, a, b){ ok(name, JSON.stringify(a)===JSON.stringify(b), "got " + JSON.stringify(a) + " want " + JSON.stringify(b)); }
function near(name, a, b, eps){ ok(name, Math.abs(a-b) <= (eps===undefined?0.011:eps), a+" vs "+b); }

function boxes(S){ return S.term.children.filter(e=>String(e.className).includes("chartbox")); }
function chartNode(S, kind){
  for(const b of boxes(S)) for(const c of (b.children||[])) if(c.dataset && c.dataset.chart===kind) return c;
  return null;
}
function chartVals(S){
  const n = chartNode(S,"bars"); if(!n) return [];
  return n.children.filter(c=>c.className==="chart-col")
    .map(c=>{ const bar=c.children.find(x=>x.dataset && x.dataset.value!==undefined); return bar?Number(bar.dataset.value):0; });
}
function run(S, cmd){ S.clearTerm(); S.runCommand(cmd); return S.lines().join("\n"); }
function seed(opts){
  const S = loadApp(opts||{}); S.boot();
  S.runCommand("add 100 餐饮 午餐");
  S.runCommand("add 60 交通 地铁");
  S.runCommand("add 240 购物 外套");
  return S;
}

/* =========================== A. 主题: 名字与登记 =========================== */
{
  const S = loadApp(); S.boot();
  eq("TH1 登记 5 套配色", S.THEMES.length, 5);
  ok("TH2 主题 id 不重复", new Set(S.THEMES.map(t=>t.id)).size === S.THEMES.length, S.THEMES.map(t=>t.id).join(","));
  ok("TH3 每个主题都有中文说明", S.THEMES.every(t=>typeof t.label==="string" && t.label.length>0), "");
  eq("TH4 默认主题是 default", S.THEMES[0].id, "default");
  ok("TH5 含 powershell / cmd 两套", ["powershell","cmd"].every(id=>S.THEMES.some(t=>t.id===id)), "");

  eq("TH6 认 id(大小写不敏感)", S.themeIdOf("PowerShell"), "powershell");
  eq("TH7 认别名 ps", S.themeIdOf("ps"), "powershell");
  eq("TH8 认别名 cmd / dos", [S.themeIdOf("cmd"), S.themeIdOf("dos")], ["cmd","cmd"]);
  eq("TH9 认别名 wsl / code", [S.themeIdOf("wsl"), S.themeIdOf("code")], ["ubuntu","vscode"]);
  eq("TH10 认中文别名「默认」", S.themeIdOf("默认"), "default");
  eq("TH11 未知名字返回 null(不静默回落)", S.themeIdOf("neon"), null);
  eq("TH12 空值返回 null", S.themeIdOf(""), null);
  eq("TH13 themeNames = 全部 id", S.themeNames(), S.THEMES.map(t=>t.id));
  eq("TH14 themeLabel", S.themeLabel("cmd"), S.THEMES.find(t=>t.id==="cmd").label);
}

/* =========================== B. 主题: 设置项 / 归一化 / 命令 =========================== */
{
  const S = loadApp(); S.boot();
  eq("TH20 默认配色是 default", S.state.settings.theme, "default");
  eq("TH21 归一化: 非法值回落 default", S.normalizeSettings({theme:"neon"}).theme, "default");
  eq("TH22 归一化: 缺字段(旧备份)回落 default", S.normalizeSettings({}).theme, "default");
  eq("TH23 归一化: 类型错也回落 default", S.normalizeSettings({theme:42}).theme, "default");
  eq("TH24 归一化: 别名归一成 id", S.normalizeSettings({theme:"ps"}).theme, "powershell");

  let out = run(S, "set theme powershell");
  eq("TH25 set theme 改的是 settings.theme", S.state.settings.theme, "powershell");
  ok("TH26 输出确认文案", /终端配色已切换/.test(out) && /PowerShell/.test(out), out.slice(0,120));

  out = run(S, "set theme neon");
  eq("TH27 未知主题不改状态", S.state.settings.theme, "powershell");
  ok("TH28 未知主题给用法提示", /用法: set theme/.test(out) && /powershell/.test(out), out.slice(0,160));

  out = run(S, "set theme");
  ok("TH29 缺参数给用法提示", /用法: set theme/.test(out), out.slice(0,120));

  const depth = S.undoDepth;
  out = run(S, "set theme powershell");
  ok("TH30 同一套配色重复设置 → 提示未改动", /未改动/.test(out), out.slice(0,120));
  eq("TH31 重复设置不产生新的撤销步", S.undoDepth, depth);

  S.runCommand("undo");
  eq("TH32 撤销回到上一套配色", S.state.settings.theme, "default");
  eq("TH33 撤销后实际应用的配色跟着回退", S.appliedTheme, "default");
  S.runCommand("redo");
  eq("TH34 重做恢复配色", S.state.settings.theme, "powershell");
  eq("TH35 重做后实际应用同步", S.appliedTheme, "powershell");

  /* 备份往返: 主题随 settings 走 */
  const text = S.serializeState();
  const S2 = loadApp(); S2.boot(); S2.restoreFromText(text);
  eq("TH36 备份往返保留配色", S2.state.settings.theme, "powershell");
  eq("TH37 导入后实际应用同步", S2.appliedTheme, "powershell");
  const S3 = loadApp(); S3.boot();
  S3.restoreFromText(JSON.stringify({ app:"budget_term", version:2, settings:{theme:"neon"}, seq:0, records:[] }));
  eq("TH38 导入非法配色回落 default", S3.state.settings.theme, "default");

  /* 换主题后「记一笔」类别候选仍然完整: 自绘浮层在刷新点按 knownCategories() 现算,
     不依赖原生 datalist 的候选缓存; 换主题(commit→refreshAll)后候选、文字、选中都要正常。 */
  const addCat = S.__doc.getElementById("add_cat");
  const pop = S.__doc.getElementById("catPop");
  S.openCatPop(addCat);
  eq("TH51 打开类别候选菜单", pop.hidden, false);
  eq("TH52 候选来自真相来源", S.catPopItems, S.knownCategories());
  ok("TH53 候选条目文字=类别名(不只写 value), 且带 data-cat",
     pop.children.length === S.knownCategories().length &&
     pop.children.every((b,i)=> b.dataset.cat === S.knownCategories()[i] && b.textContent === S.knownCategories()[i]),
     pop.children.map(b=>b.dataset.cat+"|"+b.textContent).join(","));
  S.runCommand("set theme cmd");
  eq("TH54 换主题后候选仍与真相来源一致", S.catPopItems, S.knownCategories());
  ok("TH55 换主题重建后条目文字/属性仍一致",
     pop.hidden === false && pop.children.length === S.knownCategories().length &&
     pop.children.every((b,i)=> b.dataset.cat === S.knownCategories()[i] && b.textContent === S.knownCategories()[i]),
     pop.children.map(b=>b.dataset.cat+"|"+b.textContent).join(","));

  /* 输入即筛选: 输入「餐」只剩含「餐」的类别; 清空恢复全部 */
  addCat.value = "餐";
  S.openCatPop(addCat);
  ok("TH56 输入关键词实时筛选候选", S.catPopItems.length > 0 && S.catPopItems.every(c=>c.indexOf("餐") >= 0) &&
     S.catPopItems.includes("餐饮"), S.catPopItems.join(","));
  ok("TH57 筛选后候选条目与筛选结果一一对应",
     pop.children.length === S.catPopItems.length &&
     pop.children.every((b,i)=> b.textContent === S.catPopItems[i]),
     pop.children.map(b=>b.textContent).join(","));

  /* 新类别进候选: 记一笔带新类别后(刷新点重画), 已展开的菜单里立刻出现 */
  addCat.value = "";
  S.openCatPop(addCat);
  S.runCommand("add 20 宠物 猫粮");
  ok("TH58 新记的自定义类别立刻进入候选菜单", S.catPopItems.includes("宠物"), S.catPopItems.join(","));

  /* 键盘: ↓ 高亮首个、Enter 选中并收起(不能变成提交表单) */
  const ev = (key)=>{ const e = {key, prevented:false, stopped:false,
    preventDefault(){ e.prevented = true; }, stopImmediatePropagation(){ e.stopped = true; }, stopPropagation(){} }; return e; };
  const kd = ev("ArrowDown");
  S.onCatPopKey(kd, addCat);
  eq("TH59 ↓ 高亮第一个候选", S.catPopIdx, 0);
  const ke = ev("Enter");
  S.onCatPopKey(ke, addCat);
  eq("TH60 Enter 选中高亮候选并回填输入框", addCat.value, S.knownCategories()[0]);
  ok("TH61 Enter 选中后浮层收起且事件被截住(不触发提交)", pop.hidden === true && ke.prevented && ke.stopped, "");

  /* 键盘: Esc 收起候选菜单(不改输入框值) */
  S.openCatPop(addCat);
  eq("TH62 再次打开候选菜单", pop.hidden, false);
  const esc = ev("Escape");
  S.onCatPopKey(esc, addCat);
  ok("TH63 Esc 收起浮层且不改输入框", pop.hidden === true && esc.stopped && addCat.value === S.knownCategories()[0], addCat.value);

  /* 鼠标点候选: 回填输入框 + 触发 input(供弹窗内预览) + 收起 */
  addCat.value = "";
  S.openCatPop(addCat);
  const target = pop.children.find(b => b.dataset.cat === "交通");
  ok("TH64 候选里有「交通」可点", !!target, pop.children.map(b=>b.dataset.cat).join(","));
  if(target) target.dispatch("click", {});
  ok("TH65 点候选回填输入框并收起", !!target && addCat.value === "交通" && pop.hidden === true, addCat.value);

  /* 用户输入类别的富文本字符按纯文本显示(不拼 HTML) */
  S.runCommand("add 10 <b>标签</b> 测试");
  addCat.value = "";
  S.openCatPop(addCat);
  const tagItem = pop.children.find(b => b.dataset.cat === "<b>标签</b>");
  ok("TH66 类别名按 textContent 渲染(<b> 原样显示)", !!tagItem && tagItem.textContent === "<b>标签</b>", pop.children.map(b=>b.dataset.cat).join(","));
  /* 没有匹配时的空态提示 */
  addCat.value = "不存在的类别xyz";
  S.openCatPop(addCat);
  ok("TH67 无匹配时给空态提示不报错", pop.children.length === 1 && /没有匹配的类别/.test(pop.children[0].textContent), pop.children.map(c=>c.textContent).join("|"));
  addCat.value = "";
  S.openCatPop(addCat);
  ok("TH68 输入框已有自定义类别时聚焦不丢它", S.catPopItems.includes("宠物") && S.catPopItems.includes("<b>标签</b>"), S.catPopItems.join(","));
  /* 滚动: 浮层自身滚轮/滚动条滑动不能把自己关掉; 弹窗/页面滚动才收起(否则菜单一滑就消失, 无法选到下面的类别) */
  const scrollHandlers = (S.__window._listeners && S.__window._listeners.scroll) || [];
  ok("TH69 已注册滚动收起处理器", scrollHandlers.length > 0, "");
  scrollHandlers.forEach(fn=>fn({target: pop}));
  ok("TH70 浮层自身滚动不关闭(滚轮/拖动滚动条可滑动)", pop.hidden === false, "");
  scrollHandlers.forEach(fn=>fn({target: S.__doc.getElementById("addModal")}));
  ok("TH71 弹窗/页面滚动时收起浮层", pop.hidden === true && S.catPopInput === null, "");
  /* 滚动条/滚轮可用性: 浮层容器不能拦 mousedown(否则拖不动滚动条); 候选项要拦(不抢输入框焦点) */
  S.openCatPop(addCat);
  const mdPop = {defaultPrevented:false, preventDefault(){ this.defaultPrevented = true; }};
  pop.dispatch("mousedown", mdPop);
  ok("TH72 浮层容器不拦 mousedown(滚动条可拖动)", mdPop.defaultPrevented === false, "");
  const opt0 = pop.children[0];
  const mdOpt = {defaultPrevented:false, preventDefault(){ this.defaultPrevented = true; }};
  if(opt0) opt0.dispatch("mousedown", mdOpt);
  ok("TH73 候选条目压下鼠标不抢输入框焦点", !!opt0 && mdOpt.defaultPrevented === true, "");
  S.closeCatPop();
}

/* =========================== C. 主题: 补全 / help / config / 设置页 =========================== */
{
  const S = loadApp(); S.boot();
  ok("TH40 set 第一槽给 theme", S.argCandidates("set",1,["set",""], "").includes("theme"), "");
  eq("TH41 theme 第二槽给全部主题名", S.argCandidates("set",2,["set","theme",""], ""), S.themeNames());
  ok("TH42 COMMANDS 登记了 set theme 子用法",
     S.COMMANDS.some(c=>c.sub && /^set theme/.test(c.u)), S.COMMANDS.filter(c=>c.sub).map(c=>c.u).join(" | "));
  const help = run(S, "help");
  ok("TH43 help 里能查到 set theme", /set theme <default\|powershell\|cmd\|ubuntu\|vscode>/.test(help), "");
  ok("TH44 help 说明「只换颜色」", /只换颜色/.test(help), "");
  const cfg = run(S, "config");
  ok("TH45 config 输出含「终端配色」", /终端配色/.test(cfg), cfg.slice(0,200));

  /* 设置页卡片: 按钮回灌同一条命令(双通道对称) */
  ok("TH46 SETTING_CARDS 登记了终端配色卡", S.SETTING_CARDS.some(c=>c.key==="theme" && c.title==="终端配色"), "");
  const btn = S.__doc.getElementById("o_theme_cmd");
  ok("TH47 设置页有 cmd 配色按钮", !!btn && /cmd/.test(btn.textContent), btn ? btn.textContent : "no btn");
  btn.click();
  eq("TH48 点按钮 = 回灌 set theme cmd", S.state.settings.theme, "cmd");
  S.fillThemeCard();
  ok("TH49 按钮 on 状态跟随已保存值", btn.classList.contains("on"), btn.className);
  ok("TH50 卡片摘要显示当前配色", /cmd/.test(S.liveTheme()), S.liveTheme());
}

/* =========================== D. 主题: 令牌 / 色板 / 重绘 =========================== */
{
  const S = loadApp(); S.boot();
  /* 源码契约: JS 里不新增颜色字面量(颜色一律写在 CSS 的主题块里) */
  eq("TH60 JS 内引号 hex 数量不变(仍是 23)", (js.match(/"#[0-9a-fA-F]{6}"/g)||[]).length, 23);

  /* 主题 CSS 块: 存在 / 覆盖全部令牌 / 只含颜色声明 */
  const m = /<style id="themes">([\s\S]*?)<\/style>/.exec(html);
  ok("TH61 存在 <style id=\"themes\"> 主题块", !!m, "");
  const block = m ? m[1].replace(/\/\*[\s\S]*?\*\//g, "") : "";
  const mainBlock = html.slice(0, html.indexOf("</style>"));
  const rootTokens = [...mainBlock.matchAll(/--([a-z0-9-]+)\s*:\s*#[0-9a-fA-F]{6}/g)].map(x=>x[1]);
  ok("TH62 :root 令牌已读到", rootTokens.length >= 20, rootTokens.join(","));

  const themes = [...block.matchAll(/:root\[data-theme="([a-z0-9-]+)"\]\{([\s\S]*?)\}/g)];
  eq("TH63 主题块里有 4 套非默认配色", themes.length, 4);
  ok("TH64 主题 id 与 THEMES 登记一致",
     themes.every(t=>S.THEMES.some(x=>x.id===t[1])) && S.THEMES.filter(x=>x.id!=="default").every(x=>themes.some(t=>t[1]===x.id)),
     themes.map(t=>t[1]).join(","));
  for(const [, id, body] of themes){
    const toks = [...body.matchAll(/--([a-z0-9-]+)\s*:\s*#[0-9a-fA-F]{6}\s*;?/g)].map(x=>x[1]);
    ok("TH65 主题 "+id+" 覆盖全部 :root 令牌",
       rootTokens.every(t=>toks.includes(t)), rootTokens.filter(t=>!toks.includes(t)).join(","));
    ok("TH66 主题 "+id+" 的值都是 6 位 hex(可被 withAlpha 解析)",
       [...body.matchAll(/--[a-z0-9-]+\s*:\s*([^;}]+)/g)].every(x=>/^#[0-9a-fA-F]{6}$/.test(x[1].trim())), body.slice(0,120));
  }
  /* 去掉选择器后再逐条看声明: 主题块里只允许颜色令牌, 不许出现布局/字体属性 */
  const decls = block.replace(/:root\[data-theme="[a-z0-9-]+"\]/g, "").replace(/[{}]/g, "")
                     .split(";").map(s=>s.trim()).filter(Boolean);
  ok("TH67 主题块只含颜色令牌声明(不改结构/字号/布局)",
     decls.every(d=>/^--[a-z0-9-]+\s*:\s*#[0-9a-fA-F]{6}$/.test(d)),
     decls.filter(d=>!/^--[a-z0-9-]+\s*:\s*#[0-9a-fA-F]{6}$/.test(d)).join(" | "));
  ok("TH68 主题选择器用 :root[data-theme](优先级高于 :root)",
     !/:root\s*\{[\s\S]*data-theme/.test(block) && themes.length>0, "");
  ok("TH69 主题块里没有任何布局/字体属性",
     !/(font-size|display|position|width|height|border-radius|padding|margin|flex)/.test(block), "");

  /* 色板重建: 换主题后新输出必须用新配色 */
  const keep = S.COLOR.green;
  S.COLOR.green = "#010203";
  S.rebuildPalettes();
  eq("TH70 CAT_PALETTE 首色跟着令牌走", S.CAT_PALETTE[0], "#010203");
  eq("TH71 默认类别配色跟着重建", S.catColor("餐饮"), "#010203");
  eq("TH72 等级色跟着重建", S.LEVEL_COLOR[0], "#010203");
  S.COLOR.green = keep; S.rebuildPalettes();
  eq("TH73 还原后默认类别配色回到令牌", S.catColor("餐饮"), keep);

  /* 重绘: 只替换精确匹配的旧令牌值(含 withAlpha 生成的 rgba 前缀) */
  eq("TH74 hexTriple", S.hexTriple("#3dff7a"), "61,255,122");
  eq("TH75 非 hex 返回 null", S.hexTriple("var(--green)"), null);
  eq("TH76 swapColorString 换 hex", S.swapColorString("color:#3dff7a;", [["#3dff7a","#00ff00"]]), "color:#00ff00;");
  eq("TH77 swapColorString 换 rgba 前缀",
     S.swapColorString("background:rgba(61,255,122,0.16)", [["#3dff7a","#00ff00"]]),
     "background:rgba(0,255,0,0.16)");
  /* 浏览器把行内 style 序列化成 rgb(r, g, b) —— 重绘必须认这两种写法, 否则已输出内容不会变色 */
  eq("TH77b swapColorString 换 rgb(带空格)",
     S.swapColorString("color: rgb(61, 255, 122);", [["#3dff7a","#00ff00"]]),
     "color: rgb(0, 255, 0);");
  eq("TH77c swapColorString 换 rgb(不带空格)",
     S.swapColorString("color:rgb(61,255,122)", [["#3dff7a","#00ff00"]]),
     "color:rgb(0,255,0)");
  eq("TH78 不误伤其它颜色", S.swapColorString("color:#123456", [["#3dff7a","#00ff00"]]), "color:#123456");

  /* applyTheme / syncTheme 幂等 */
  eq("TH79 applyTheme 返回 id", S.applyTheme("cmd"), "cmd");
  eq("TH80 appliedTheme 记录", S.appliedTheme, "cmd");
  S.state.settings.theme = "cmd";
  eq("TH81 syncTheme 幂等(不重复应用)", S.syncTheme(), "cmd");
  S.state.settings.theme = "ubuntu";
  eq("TH82 syncTheme 跟随 state 变化", S.syncTheme(), "ubuntu");
  S.state.settings.theme = "default"; S.syncTheme();
}

/* =========================== E. 趋势线: 参数解析 =========================== */
{
  const S = loadApp(); S.boot();
  const P = S.parseChartArgs;
  for(const w of ["trend","line","折线","折线图","趋势","趋势图"]){
    eq("TR1 图型关键字 "+w, P([w]).type, "trend");
  }
  for(const w of ["+trend","trend+","叠加","叠加趋势","overlap","withtrend"]){
    eq("TR2 叠加关键字 "+w, P([w]).overlay, true);
  }
  eq("TR3 默认不叠加(向后兼容)", P([]), {kind:"",type:"both",cat:null,ref:null,bad:null,overlay:false});
  eq("TR4 叠加与窗口/图型位置无关", P(["+trend","week","bar"]), {kind:"week",type:"bar",cat:null,ref:null,bad:null,overlay:true});
  eq("TR5 叠加可与类别同用", P(["餐饮","叠加","month"]), {kind:"month",type:"both",cat:"餐饮",ref:null,bad:null,overlay:true});
  eq("TR6 未知 token 仍当类别", P(["trend","餐饮"]), {kind:"",type:"trend",cat:"餐饮",ref:null,bad:null,overlay:false});
  eq("TR7 叠加标记不占类别槽", P(["叠加","餐饮","交通"]).bad, "只能指定一个类别");
}

/* =========================== F. 趋势线: 累计口径 =========================== */
{
  const S = seed();
  const {win, name, isDay} = S.resolveWindow("week", null, null);
  const data = S.chartBuckets(win, isDay, null);
  const s = S.trendSeries(data);
  const sum = data.buckets.reduce((a,b)=>a+b.total, 0);
  near("TR10 期末累计 = 各桶金额之和", s.total, sum);
  near("TR11 期末累计 = 窗口总消费", s.total, win.total);
  ok("TR12 累计序列非递减", s.vals.every((v,i)=> i===0 || v>=s.vals[i-1]), JSON.stringify(s.vals));
  eq("TR13 序列长度 = 桶数", s.count, data.buckets.length);
  ok("TR14 预算模式带累计参考线", Array.isArray(s.refs) && s.refs.length===s.count, JSON.stringify(s.refs));
  near("TR15 累计参考 = 各桶参考之和", s.refTotal, data.buckets.reduce((a,b)=>a+b.quota,0));
  ok("TR16 按时间段不是类别模式", s.byCat === false, String(s.byCat));
  ok("TR17 刻度上限 ≥ 期末累计", s.max >= s.total, s.max+" vs "+s.total);

  /* 单日窗口(按类别分桶) → 累计占比 */
  const day = S.resolveWindow("day", null, null);
  const ddata = S.chartBuckets(day.win, day.isDay, null);
  const ds = S.trendSeries(ddata);
  ok("TR18 单日窗口走累计占比", ds.byCat === true && ds.refs === null, JSON.stringify([ds.byCat, ds.refs]));
  eq("TR19 占比刻度上限 100", ds.max, 100);
  ok("TR20 末项占比 = 100%", Math.abs(ds.vals[ds.vals.length-1] - 100) < 0.011, JSON.stringify(ds.vals));

  /* 仅记账模式: 没有参考额度 → 不画参考线 */
  const L = seed(); L.runCommand("budget off");
  const lw = L.resolveWindow("week", null, null);
  const ls = L.trendSeries(L.chartBuckets(lw.win, lw.isDay, null));
  eq("TR21 仅记账模式不画累计参考线", ls.refs, null);

  /* 无 SVG 能力的环境(测试桩)不抛错 */
  eq("TR22 drawTrendSvg 在无 SVG 环境返回 null", S.drawTrendSvg({children:[], dataset:{}, style:{}}, s), null);

  /* 重画必须先摘掉旧折线 —— 浏览器实测踩过: 靠桩属性判断父子关系 → 真实 DOM 里旧节点摘不掉, 两条线叠在一起 */
  const wrap = S.__doc.createElement("div");
  const old = S.__doc.createElement("svg");
  wrap.appendChild(old); wrap._trendSvg = old;
  eq("TR23 dropTrendSvg 摘掉旧折线", S.dropTrendSvg(wrap), true);
  eq("TR24 旧折线已不在容器里", wrap.children.length, 0);
  eq("TR25 没有旧折线时什么都不做", S.dropTrendSvg(wrap), false);
  ok("TR26 drawTrendSvg 内部调用 dropTrendSvg", /dropTrendSvg\(wrap\);/.test(js), "");
}

/* =========================== G. 趋势线: 输出 =========================== */
{
  const S = seed();
  const plain = run(S, "chart week bar");
  ok("TR30 默认输出里没有趋势(向后兼容)", !/累计/.test(plain), plain.slice(0,200));

  const t = run(S, "chart week trend");
  ok("TR31 独立趋势图有标题", /趋势图 · 累计消费/.test(t), t.slice(0,200));
  ok("TR32 注明累计口径与纵轴", /纵轴 0 ~ ¥/.test(t), t.slice(0,400));
  ok("TR33 输出期末累计消费", /期末累计消费/.test(t), t.slice(0,400));
  ok("TR34 输出期末累计参考与差额", /期末累计参考/.test(t) && /累计差额/.test(t), t.slice(0,400));
  ok("TR35 图型行写「趋势图」", /图型: 趋势图/.test(t), t.slice(0,200));
  const node = chartNode(S, "trend");
  ok("TR36 渲染出 trend 图形节点", !!node && node.dataset.kind==="date", node ? JSON.stringify(node.dataset) : "null");
  ok("TR37 趋势图列数 = 桶数", node && node.children.filter(c=>c.className==="chart-col").length === node.dataset.count*1,
     node ? node.dataset.count : "");
  ok("TR38 不画柱(独立趋势图只有列标签)", !node || node.children.every(c=>c.className!=="chart-bar"), "");

  const ov = run(S, "chart week bar +trend");
  ok("TR40 叠加时输出累计图例", /累计消费/.test(ov), ov.slice(0,300));
  ok("TR41 叠加时写明纵轴独立", /纵轴独立于柱高/.test(ov), ov.slice(0,400));
  ok("TR42 叠加后柱状图仍在", chartVals(S).length > 0, JSON.stringify(chartVals(S)));
  ok("TR43 叠加不改变窗口与数据明细", /数据明细/.test(ov), "");

  const ov2 = run(S, "chart week 叠加");
  ok("TR44 中文「叠加」等效", /累计消费/.test(ov2), ov2.slice(0,300));

  const rep = run(S, "report week +trend");
  ok("TR45 report 也能叠加", /累计消费/.test(rep) && /柱状图/.test(rep), rep.slice(0,300));
  const repPlain = run(S, "report week");
  ok("TR46 report 默认不叠加", !/累计消费/.test(repPlain), repPlain.slice(0,300));

  /* 只有一个桶 → 给提示, 不画假线 */
  const one = loadApp(); one.boot();
  one.runCommand("add 50 餐饮 午餐");
  const txt = run(one, "chart day trend");
  ok("TR47 单桶给提示", /画不出趋势线/.test(txt), txt.slice(0,300));
  ok("TR48 单桶仍输出数据明细", /数据明细/.test(txt), "");

  /* 补全与用法 */
  const cands = S.argCandidates("chart", 1, ["chart"], "");
  ok("TR50 chart 补全含 trend", cands.includes("trend"), cands.join(","));
  ok("TR51 chart 补全含 +trend", cands.includes("+trend"), cands.join(","));
  ok("TR52 report 补全含 +trend", S.argCandidates("report", 1, ["report"], "").includes("+trend"), "");
  const bad = run(S, "chart day week");
  ok("TR53 用法提示里写了 trend / +trend", /trend/.test(bad) && /\+trend/.test(bad), bad.slice(0,200));
  const help = run(S, "help");
  ok("TR54 help 里能查到 trend 与 +trend", /trend/.test(help) && /\+trend/.test(help), "");
}

/* =========================== H. 文档同步 =========================== */
{
  ok("DOC1 README 命令表含 set theme", /`set theme/.test(readme), "");
  ok("DOC2 README 命令表含 trend 图型", /trend/.test(readme), "");
  ok("DOC3 README 有 v0.2.0 更新记录", /### v0\.2\.0/.test(readme), "");
  ok("DOC4 README 当前版本同步", /当前版本：\*\*v0\.2\.3\*\*/.test(readme), "");
}

/* =========================== I. 类别菜单: 真实事件接线 ===========================
   放在文件最后新建的 app: 共享 DOM 桩上, 本 app 的监听器最后注册、最后执行;
   聚焦/输入/点外部/Esc/点候选 都走 addEventListener 绑定的真实处理器(不只测裸函数)。 */
{
  const W = loadApp(); W.boot();
  const d = W.__doc;
  const inp = d.getElementById("add_cat");
  const pop = d.getElementById("catPop");
  inp.dispatch("focus", {target: inp});
  ok("EV1 聚焦事件展开类别菜单", pop.hidden === false && W.catPopInput === inp, "");
  inp.value = "餐";
  inp.dispatch("input", {target: inp});
  ok("EV2 输入事件实时筛选候选", W.catPopItems.length > 0 && W.catPopItems.every(c=>c.indexOf("餐")>=0),
     W.catPopItems.join(","));
  /* 点击浮层外收起: 文档级捕获 click 处理器(共享 doc 上的处理器都会跑, 本 app 的闭包也跑) */
  const docClicks = (d._documentListeners && d._documentListeners.click) || [];
  ok("EV3 已注册文档级点击收起", docClicks.length > 0, "");
  docClicks.forEach(fn=>fn({target: d.getElementById("addModal")}));
  ok("EV4 点浮层外收起菜单", pop.hidden === true && W.catPopInput === null, "");
  /* Esc 收起(键盘处理器靠捕获阶段先于回车提交; 共享桩上直接调本 app 的处理器, 不受其它 app 监听器顺序影响) */
  inp.value = "";
  W.openCatPop(inp);
  ok("EV5 再次打开候选菜单", pop.hidden === false, "");
  W.onCatPopKey({key:"Escape", preventDefault(){}, stopImmediatePropagation(){}, stopPropagation(){}}, inp);
  ok("EV6 Esc 收起菜单", pop.hidden === true && W.catPopInput === null, "");
  /* 点候选条目回填输入框 */
  inp.value = "";
  W.openCatPop(inp);
  const opt = pop.children.find(b => b.dataset && b.dataset.cat === "交通");
  ok("EV7 展开后有「交通」条目", !!opt, pop.children.map(b=>b.dataset && b.dataset.cat).join(","));
  if(opt) opt.dispatch("click", {});
  ok("EV8 点候选条目回填输入框并收起", inp.value === "交通" && pop.hidden === true, inp.value);
}

console.log("PASS " + pass + " / FAIL " + fails.length);
for(const f of fails) console.log("  ✗ " + f);
process.exit(fails.length? 1 : 0);
