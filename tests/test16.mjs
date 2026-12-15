// v0.2.0 护栏:
//   ① budget log 逐期明细(口径同源 / 只读 / limit / 仅记账形态)
//   ② CSV 明细导出(BOM / 表头 / 转义 / 行数)
//   ③ 批量粘贴导入(CSV/TSV/空格 / 列顺序自由 / 错误行 / 一步撤销 / 命令通道)
//   ④ 导入前预览(差异统计 / 版本过新拒绝 / 确认与取消)
//   ⑤ 批量操作(del 多选与区间 / update cat 合并)
//   ⑥ 命令历史持久化(独立键 / 上限 / geokey 不落盘 / Ctrl+R)
//   ⑦ M3 解析入口(parseAmount 千分位 / parsePercent / parseIntIn)
//   ⑧ M5 工具栏 data-action / data-cmd 拆分
//   ⑨ M7 BACKUP_FORMAT 校验
//   ⑩ M4/M6/M8 弹窗骨架·错误策略·事务
//   ⑪ v0.2.2 金额边界(负数/零/不足一分拒绝, 千分位在命令与弹窗同一口径)
//   ⑫ v0.2.2 created 读取点(list 行 / CSV 末列 / 报告)
//   ⑬ v0.2.2 显式记录 id 分配器(allocRecordId 唯一取号)
//   ⑭ v0.2.2 分区注释标题统一为 /* ===== 标题 ===== */ 一种写法
import fs from "node:fs";
import { loadApp } from "./app.mjs";
import { HTML_PATH } from "./env.mjs";

const html = fs.readFileSync(HTML_PATH, "utf8");
const jsCode = html.slice(html.indexOf("<script>")).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^[ \t]*\/\/.*$/gm, "");

let pass = 0; const fails = [];
function ok(name, cond, detail){ if(cond) pass++; else fails.push(name + (detail!==undefined? ("  >> " + detail) : "")); }
function eq(name, a, b){ ok(name, JSON.stringify(a)===JSON.stringify(b), "got " + JSON.stringify(a) + " want " + JSON.stringify(b)); }
function mk(opts){ const S = loadApp(opts); S.boot(); return S; }
function rec(id, date, cat, amount, note, wallet){
  return { id, date, category:cat, amount, note:note||"", place:"", wallet:wallet||0,
           amortDays:1, amortTotal:amount, mm:0, idx:0, moneyInv:0, indexInv:0, created:date };
}
function backupWith(records, extra){
  return JSON.stringify(Object.assign({
    app:"budget_term", version:2,
    settings:{ budget:1000, periodMode:"month", monthStart:1, epoch:"2027-06-01" },
    seq: records.reduce((m,r)=>Math.max(m,r.id),0), records
  }, extra||{}));
}

/* ===================== ① budget log ===================== */
{
  const S = mk();
  /* 关键夹具: 一笔 30 天的分摊成本跨 7/8 两期 —— 逐期消费必须按"落在该期的天数"计,
     只按 r.date 求和的话 7 月会是 0、8 月会漏掉 130 元(变异测试 m_budgetlog_window 打的就是这里)。 */
  S.restoreFromText(backupWith([
    rec(1,"2027-06-10","餐饮",850,"六月"),
    { id:2, date:"2027-07-15", category:"房租", amount:10, note:"", place:"", wallet:0,
      amortDays:30, amortTotal:300, mm:0, idx:0, moneyInv:0, indexInv:0, created:"2027-07-15" },
    rec(3,"2027-08-10","交通",300,"八月"),
  ]));
  const h = S.budgetHistory(0);
  eq("BL1 逐期明细覆盖账本起点到当前期", h.rows.map(r=>r.p.start), ["2027-06-01","2027-07-01","2027-08-01"]);
  eq("BL2 发放取 effectiveBudget", h.rows.map(r=>r.B), [1000,1000,1000]);
  eq("BL3 消费按 collectWindow(分摊/窗口同口径)", h.rows.map(r=>r.consumption), [850,170,430]);
  eq("BL4 占用 = 消费 ÷ N", h.rows.map(r=>r.used), [1000,200,505.88]);
  eq("BL5 结余/透支 = 占用 − 发放", h.rows.map(r=>r.carry), [0,-800,-494.12]);
  eq("BL6 累计可用 = 累计发放 − 累计占用", h.rows.map(r=>r.cum), [0,800,1294.12]);
  ok("BL7 当前期标记", h.rows[2].current === true && h.rows[0].current === false);

  eq("BL8 limit 取最近 N 期", S.budgetHistory(2).rows.map(r=>r.p.start), ["2027-07-01","2027-08-01"]);
  eq("BL9 total 始终是全部期数", S.budgetHistory(2).total, 3);

  const before = S.serializeState(), depth = S.undoDepth;
  S.clearTerm(); S.runCommand("budget log 2");
  const out = S.lines().join("\n");
  ok("BL10 输出标题与口径说明", /逐期预算明细/.test(out) && /结余\/透支/.test(out), out.slice(0,120));
  ok("BL11 limit 生效(不显示更早的期)", out.includes("2027-07-01") && out.includes("2027-08-01") && !out.includes("2027-06-01"));
  ok("BL12 当前期标注「进行中」", out.includes("进行中"));
  eq("BL13 只读: 不改 state", S.serializeState(), before);
  eq("BL14 只读: 不产生撤销步", S.undoDepth, depth);

  S.clearTerm(); S.runCommand("budget log all");
  ok("BL15 all 列出全部期", S.lines().join("\n").includes("2027-06-01"));
  S.clearTerm(); S.runCommand("budget log 0");
  ok("BL16 非法 N 给用法提示", /用法: budget log/.test(S.lines().join("\n")));

  S.runCommand("budget off");
  S.clearTerm(); S.runCommand("budget log");
  const led = S.lines().join("\n");
  ok("BL17 仅记账模式换成消费/笔数形态", /逐期消费明细/.test(led) && /笔数/.test(led) && !/本期发放/.test(led), led.slice(0,160));
  ok("BL18 仅记账模式不编造发放/累计", !/累计可用/.test(led) && !/结余\/透支/.test(led));
}

/* ===================== ② CSV 导出 ===================== */
{
  const S = mk();
  S.restoreFromText(backupWith([
    rec(1,"2027-06-10","餐饮",50,'午,餐"特"',1),
    rec(2,"2027-06-11","交通",30,"地铁",1),
  ]));
  const csv = S.buildLedgerCsv();
  ok("CS1 带 UTF-8 BOM", csv.charCodeAt(0) === 0xFEFF);
  ok("CS2 表头完整", csv.split("\r\n")[0].includes("id,date,category,amount,amortDays,amortTotal,note,place,wallet"));
  ok("CS3 CRLF 行尾", csv.includes("\r\n") && !/[^\r]\n/.test(csv));
  ok("CS4 逗号/引号按 RFC4180 转义", csv.includes('"午,餐""特"""'), csv.split("\r\n")[1]);
  const rows = csv.replace(/^\uFEFF/,"").split("\r\n").filter(Boolean);
  eq("CS5 行数 = 表头 + 记录数", rows.length, 3);
  ok("CS6 钱包列写名字", rows[1].includes("默认钱包"), rows[1]);
  eq("CS7 csvCell 纯文本不引号", S.csvCell("abc"), "abc");
  eq("CS8 csvCell 换行也转义", S.csvCell("a\nb"), '"a\nb"');

  S.clearTerm(); S.runCommand("export csv");
  ok("CS9 命令通道输出文件名", /budget_ledger_2027-08-30\.csv/.test(S.lines().join("\n")), S.lines().join("|"));
  ok("CS10 export csv 不改账本", S.state.records.length === 2);
}

/* ===================== ③ 批量粘贴导入 ===================== */
{
  const S = mk();
  const csv = [
    "日期,金额,类别,备注,钱包",
    "2027-08-01,50,餐饮,午餐,默认钱包",
    '2027-08-02,30,交通,"地铁,换乘"',
    "2027-13-40,10,餐饮,坏日期",
    "abc,餐饮",
  ].join("\n");
  const p = S.parseImportText(csv);
  eq("PI1 跳过表头 + 识别有效行", p.rows.length, 2);
  eq("PI2 错误行单独统计", p.errors.length, 2);
  eq("PI3 日期/金额/类别/备注", [p.rows[0].date,p.rows[0].amount,p.rows[0].category,p.rows[0].note],
     ["2027-08-01",50,"餐饮","午餐"]);
  ok("PI4 钱包按名字匹配", p.rows[0].wallet === S.state.wallets[0].id, String(p.rows[0].wallet));
  ok("PI5 引号内逗号不被拆列", p.rows[1].note === "地铁,换乘", p.rows[1].note);
  ok("PI6 非法日期不落成今天", p.errors.some(e=>/日期无效/.test(e.msg)));
  ok("PI7 缺金额行被拒", p.errors.some(e=>/缺少金额/.test(e.msg)));

  const tsv = S.parseImportText("2027-08-03\t120\t购物\t外套");
  eq("PI8 TSV 可识别", [tsv.rows.length, tsv.rows[0].amount, tsv.rows[0].category, tsv.rows[0].note],
     [1,120,"购物","外套"]);

  const ws = S.parseImportText("80 娱乐 电影");
  eq("PI9 空格分隔 + 日期默认今天", [ws.rows[0].amount, ws.rows[0].category, ws.rows[0].note, ws.rows[0].date],
     [80,"娱乐","电影","2027-08-30"]);

  const money = S.parseImportText('"¥1,200",房租,月付');
  eq("PI10 金额支持 ¥ 与千分位", money.rows[0] && money.rows[0].amount, 1200);

  const beforeN = S.state.records.length, beforeU = S.undoDepth;
  const r = S.applyPasteImport("2027-08-04,60,餐饮,咖啡\n2027-08-05,70,交通,打车");
  eq("PI11 批量导入返回条数", r.added, 2);
  eq("PI12 记录已入账", S.state.records.length, beforeN + 2);
  eq("PI13 整批只压一条撤销", S.undoDepth, beforeU + 1);
  ok("PI14 默认钱包已写入", S.state.records.slice(-2).every(x=>x.wallet === S.state.wallets[0].id));
  const ids = S.state.records.map(x=>x.id);
  eq("PI15 编号不重复", new Set(ids).size, ids.length);

  S.undo();
  eq("PI16 undo 一次撤回整批", S.state.records.length, beforeN);

  const u2 = S.undoDepth;
  S.clearTerm(); S.runCommand("import 2027-08-06,90,购物,日用品");
  eq("PI17 命令通道也可导入", S.state.records.length, beforeN + 1);
  eq("PI18 命令通道同样只压一条撤销(不嵌套 mutate)", S.undoDepth, u2 + 1);
  ok("PI19 命令通道输出摘要", /已导入/.test(S.lines().join("\n")), S.lines().join("|"));

  S.clearTerm(); S.runCommand("import");
  ok("PI20 import 无参数打开粘贴面板", S.__doc.getElementById("pasteWrap").classList.contains("open"));
}

/* ===================== ④ 导入前预览 ===================== */
{
  const S = mk();
  S.runCommand("add 10 餐饮 现有");
  const bk = backupWith([rec(1,"2027-06-10","餐饮",50,"a"), rec(2,"2027-06-11","交通",30,"b")]);
  const p = S.restorePreviewData(bk);
  eq("RP1 预览统计备份记录数", p.records, 2);
  eq("RP2 预览新增/消失", [p.add, p.del], [1, 0]);
  ok("RP3 预览日期范围", p.backupRange === "2027-06-10 ~ 2027-06-11", p.backupRange);
  ok("RP4 预览行说明整份覆盖", S.restorePreviewLines(p).some(l=>/整份覆盖/.test(l)));

  const before = S.state.records.length;
  S.openRestorePreview(bk);
  ok("RP5 打开确认弹窗", S.__doc.getElementById("confirmWrap").classList.contains("open"));
  S.closeConfirm();
  eq("RP6 取消不改账本", S.state.records.length, before);

  S.openRestorePreview(bk);
  S.confirmAccept();
  eq("RP7 确认后整份覆盖", S.state.records.length, 2);
  ok("RP8 确认弹窗已关闭", !S.__doc.getElementById("confirmWrap").classList.contains("open"));
  eq("RP9 导入仍是一步撤销", S.undoDepth, 2);

  let threw = false;
  try{ S.restorePreviewData(JSON.stringify({ app:"budget_term", version:3, records:[] })); }catch(e){ threw = /更新的版本/.test(e.message); }
  ok("RP10 格式过新拒绝并说明原因", threw);
  let threw2 = false;
  try{ S.restoreFromText(JSON.stringify({ app:"budget_term", version:3, records:[] })); }catch(e){ threw2 = true; }
  ok("RP11 restoreFromText 同样拒绝", threw2);
  eq("RP12 无 version 的旧备份按 v1 兼容", S.assertBackupFormat({}), 1);
  eq("RP13 serializeState 写 BACKUP_FORMAT", JSON.parse(S.serializeState()).version, S.BACKUP_FORMAT);
}

/* ===================== ⑤ 批量操作 ===================== */
{
  const S = mk();
  for(const c of ["a","b","c","d","e"]) S.runCommand("add 10 餐饮 "+c);
  eq("BD1 初始 5 条", S.state.records.length, 5);
  S.clearTerm(); S.runCommand("del 1 3-4");
  eq("BD2 多选 + 区间一次删除", S.state.records.map(r=>r.id), [2,5]);
  ok("BD3 输出汇总", /已删除 3 条/.test(S.lines().join("\n")), S.lines().join("|"));
  S.undo();
  eq("BD4 一次 undo 全部恢复", S.state.records.length, 5);

  const n = S.state.records.length;
  S.clearTerm(); S.runCommand("del 1 x");
  eq("BD5 非法编号整条中止(不删一半)", S.state.records.length, n);
  ok("BD6 提示编号无效", /编号无效/.test(S.lines().join("\n")));
  S.clearTerm(); S.runCommand("del 99");
  ok("BD7 未找到给提示", /未找到/.test(S.lines().join("\n")));
  eq("BD8 未找到不改账本", S.state.records.length, n);

  S.runCommand("set category 餐饮 400");
  S.runCommand("update cat 餐饮 吃饭");
  ok("BD9 记录类别已合并", S.state.records.every(r=>r.category === "吃饭"));
  ok("BD10 类别额度随类别合并", S.state.settings.categoryBudget["吃饭"] === 400
     && S.state.settings.categoryBudget["餐饮"] === undefined, JSON.stringify(S.state.settings.categoryBudget));
  S.undo();
  ok("BD11 undo 恢复类别", S.state.records.every(r=>r.category === "餐饮"));
  S.clearTerm(); S.runCommand("update cat");
  ok("BD12 缺参数给用法", /用法: update cat/.test(S.lines().join("\n")));
}

/* ===================== ⑥ 命令历史 ===================== */
{
  const S = mk();
  S.runCommand("add 10 餐饮 甲");
  S.runCommand("add 20 交通 乙");
  const saved = JSON.parse(S.__storage.getItem(S.HIST_KEY) || "[]");
  ok("HS1 历史写入独立键", saved.includes("add 10 餐饮 甲") && saved.includes("add 20 交通 乙"), JSON.stringify(saved));
  ok("HS2 历史不写进账本键", !(S.__storage.getItem("budget_term_v1") || "").includes("add 20 交通"));

  S.runCommand("config set geokey test-key-123");
  const saved2 = JSON.parse(S.__storage.getItem(S.HIST_KEY) || "[]");
  ok("HS3 geokey 命令不落盘", !saved2.some(x=>/geokey/.test(x)), JSON.stringify(saved2.slice(-2)));

  const seeded = mk({ seedStorage:{ [S.HIST_KEY]: JSON.stringify(Array.from({length:300},(_,i)=>"cmd"+i)) } });
  eq("HS4 载入时截到上限", seeded.history.length, S.HIST_MAX);
  eq("HS5 保留最近的命令", seeded.history[seeded.history.length-1], "cmd299");

  const inp = S.__doc.getElementById("cmdline");
  inp.value = "交通";
  S.historyReverseSearch();
  eq("HS6 Ctrl+R 找到最近匹配", inp.value, "add 20 交通 乙");
  S.historyReverseSearch();
  ok("HS7 没有更早匹配时保留当前输入", inp.value === "add 20 交通 乙");
}

/* ===================== ⑦ M3 解析入口 ===================== */
{
  const S = mk();
  eq("M3.1 parseAmount 支持千分位", S.parseAmount("1,200"), 1200);
  eq("M3.2 parseAmount 支持空格分隔", S.parseAmount("1 200"), 1200);
  eq("M3.3 parseAmount 拒绝科学计数法", S.parseAmount("1e3"), null);
  eq("M3.4 parseAmount 拒绝 r2 后为 0", S.parseAmount("0.001"), null);
  eq("M3.5 parsePercent 范围 0~100", [S.parsePercent("0"),S.parsePercent("100"),S.parsePercent("101")], [0,100,null]);
  eq("M3.6 parsePercent 拒绝 8e2", S.parsePercent("8e2"), null);
  eq("M3.7 parseIntIn 只收整数", [S.parseIntIn("3",1,10),S.parseIntIn("3.7",1,10),S.parseIntIn("0",1,10)], [3,null,null]);
  eq("M3.7b parsePercent 接受 80% 写法", S.parsePercent("80%"), 80);

  S.clearTerm(); S.runCommand("set alert 8e2");
  ok("M3.8 set alert 不再把 8e2 收成 800", /用法: set alert/.test(S.lines().join("\n"))
     && JSON.stringify(S.state.settings.thresholds) === JSON.stringify([80,100]), S.lines().join("|"));
  S.clearTerm(); S.runCommand("set alert 70,90");
  eq("M3.9 合法阈值仍生效", S.state.settings.thresholds, [70,90]);

  S.clearTerm(); S.runCommand("set rate index 8e2");
  ok("M3.10 set rate 拒绝科学计数法", /用法: set rate/.test(S.lines().join("\n")));
  S.clearTerm(); S.runCommand("config set invest 15");
  ok("M3.11 比例命令走 parsePercent", Math.abs(S.state.settings.consumeShare-0.85) < 1e-9);
  S.clearTerm(); S.runCommand("config set invest 101");
  ok("M3.12 超范围比例被拒", /比例超出范围/.test(S.lines().join("\n")));

  const d = (id)=>S.__doc.getElementById(id);
  d("b_daily").value = "1,200";
  S.saveDailyBudget();
  eq("M3.13 弹窗金额与命令同一口径(千分位)", S.state.settings.dailyBudget, 1200);
}

/* ===================== ⑧ M5 data-action / data-cmd ===================== */
{
  const S = mk();
  const cmds = [...html.matchAll(/data-cmd="([^"]+)"/g)].map(m=>m[1]);
  const acts = [...html.matchAll(/data-action="([^"]+)"/g)].map(m=>m[1]);
  ok("M5.1 UI 动作改用 data-action", ["open-add","backup-download","restore-file","open-paste","autosave-dir"]
     .every(a=>acts.includes(a)), JSON.stringify(acts));
  ok("M5.2 旧 UI 动作不再混在 data-cmd", !cmds.some(c=>["open-add","backup-download","restore-file","autosave-dir","open-paste"].includes(c)),
     JSON.stringify(cmds));
  ok("M5.3 data-cmd 都是真命令", cmds.every(c=>c.startsWith("export ") || S.COMMAND_NAMES.includes(c.split(/\s+/)[0])),
     JSON.stringify(cmds));
  ok("M5.4 bindToolbar 分两个分支", /const act=b\.dataset\.action;/.test(jsCode) && /const c=b\.dataset\.cmd;/.test(jsCode));
  ok("M5.5 导入下拉进 DD_IDS", S.DD_IDS.includes("importDd"), S.DD_IDS.join(","));
  ok("M5.6 新弹窗进 MODAL_IDS", S.MODAL_IDS.includes("pasteWrap") && S.MODAL_IDS.includes("confirmWrap"));
}

/* ===================== ⑨ M4 弹窗骨架与控件 ID 规范 ===================== */
{
  /* 骨架: 9 个弹窗全部走 .mwrap/.mbox 两个类 —— 新增弹窗不必再往选择器列表里补 ID。
     护栏针对的缺陷: 新弹窗漏进 ID 列表 → 宽度/边框/输入框底色/按钮颜色全丢(黑字看不见)。 */
  const WRAPS = ["addWrap","budgetWrap","investWrap","periodWrap","geoWrap","catWrap","dateWrap","pasteWrap","confirmWrap"];
  const BOXES = ["addModal","budgetModal","investModal","periodModal","geoModal","catModal","dateModal","pasteModal","confirmModal"];
  const missW = WRAPS.filter(id => !new RegExp('<div id="'+id+'" class="mwrap">').test(html));
  const missB = BOXES.filter(id => !new RegExp('<div id="'+id+'" class="mbox">').test(html));
  eq("M4.1 全部弹窗遮罩挂 .mwrap", missW, []);
  eq("M4.2 全部弹窗面板挂 .mbox", missB, []);

  /* 骨架样式只在类上定义一次: 不能再出现按 9 个 ID 逐条列的选择器 */
  ok("M4.3 骨架选择器收在 .mwrap/.mbox", /\.mwrap\{position:fixed/.test(html) && /\.mbox\{/.test(html)
     && !/#(addWrap|budgetWrap|geoWrap|pasteWrap)[,{]/.test(html), "");

  /* 控件 ID: #<名字>Modal + #<名字>_<字段> / #<名字>_ok / #<名字>_cancel —— 旧的 5 套前缀一律不许回来 */
  const legacy = ['id="f_','id="fa_','id="fr_','id="btnSubmit"','id="btnCancel"','id="mTitle"','id="mTabs"','id="mp_add"'];
  eq("M4.4 旧控件前缀清零", legacy.filter(x=>html.includes(x)), []);
  const CONFIRM = { addWrap:"add_ok", budgetWrap:"b_current", investWrap:"i_save", periodWrap:"p_save",
                    geoWrap:"g_save", catWrap:"c_save", dateWrap:"d_ok", pasteWrap:"paste_ok", confirmWrap:"confirm_ok" };
  const CANCEL  = { addWrap:"add_cancel", budgetWrap:"b_cancel", investWrap:"i_cancel", periodWrap:"p_cancel",
                    geoWrap:"g_cancel", catWrap:"c_cancel", dateWrap:"d_cancel", pasteWrap:"paste_cancel", confirmWrap:"confirm_cancel" };
  eq("M4.5 每个弹窗都有 #<名字>_ok / _save 主按钮",
     Object.values(CONFIRM).filter(id => !html.includes('id="'+id+'"')), []);
  eq("M4.6 每个弹窗都有 #<名字>_cancel 取消按钮",
     Object.values(CANCEL).filter(id => !html.includes('id="'+id+'"')), []);

  /* 按钮颜色只有语义类: 每个 .mbtns 里的按钮必须挂 primary/danger/accent/ghost 之一 */
  const groups = [...html.matchAll(/<div class="mbtns">([\s\S]*?)<\/div>/g)].map(m=>m[1]);
  const naked = [];
  for(const g of groups){
    for(const b of g.matchAll(/<button [^>]*>/g)){
      if(!/class="(primary|danger|accent|ghost)"/.test(b[0])) naked.push(b[0]);
    }
  }
  eq("M4.7 每个弹窗按钮都挂语义颜色类", naked, []);
  ok("M4.8 按钮颜色不再按 ID 逐条定义", /\.mbtns button\.primary\{/.test(html) && /\.mbtns button\.ghost\{/.test(html)
     && !/#(add_ok|b_current|d_ok|b_daily_save|g_save|p_save|i_save)[,{: ]/.test(html), "");
}

/* ===================== ⑩ M6 错误策略三档 ===================== */
{
  /* 统一留痕入口: 不许再出现 try{console.warn(...)}catch(_e){} 这种"给留痕再套一层"
     (jsCode 已去掉注释, 策略说明文字里的示例不会误伤) */
  ok("M6.1 留痕走 errWarn 单一入口", /function errWarn\(tag, e\)\{/.test(html));
  ok("M6.2 不再出现嵌套 catch(_e) 吞掉留痕本身", !/catch\s*\(\s*_e\s*\)/.test(jsCode));
  ok("M6.3 源码里没有留空的 catch 块", !/catch\s*\([^)]*\)\s*\{\s*\}/.test(html));

  /* 每个 catch 都必须在原地标一档: E1 用户可见 / E2 可降级 / E3 预期失败(标注可写在同一行或下一行)。
     扫描时跳过注释块(策略说明本身就在讲这三档)。 */
  const srcLines = html.split("\n");
  const bad = [];
  let inBlock = false;
  srcLines.forEach((l, i)=>{
    if(!inBlock && l.includes("/*")) inBlock = true;
    const opened = inBlock;
    if(inBlock && l.includes("*/")) inBlock = false;
    if(!/catch\s*\(/.test(l)) return;
    if(/E[123]/.test(l) || /E[123]/.test(srcLines[i+1] || "")) return;
    if(opened && !l.includes("*/")) return;               // 整行都在注释里
    bad.push((i+1) + ": " + l.trim().slice(0, 70));
  });
  eq("M6.4 每个 catch 都标了档位(E1/E2/E3)", bad, []);

  /* E2(可降级)必须真的留痕: 标了 E2 的那一行里就要有 errWarn 调用 */
  const e2Lines = srcLines.filter(l=>/\/\* E2/.test(l));
  eq("M6.5 E2 站点全部走 errWarn 留痕", e2Lines.filter(l=>!/errWarn\(/.test(l)), []);

  /* 行为: errWarn 不抛、格式固定 [tag] message(控制台桩把 warn 收进 __logs) */
  const S = mk();
  let threw = false;
  try{ S.errWarn("probe", null); S.errWarn("probe", {message:"坏了"}); }catch(e){ threw = true; }
  ok("M6.6 errWarn 任何输入都不抛", !threw, "");
  ok("M6.7 errWarn 输出 [tag] message", S.__logs.some(x=>x === "WARN [probe] 坏了") && S.__logs.some(x=>x === "WARN [probe] null"), S.__logs.join("|"));
}

/* ===================== ⑪ M8 多步变更事务化 ===================== */
{
  const S = mk();
  S.restoreFromText(backupWith([rec(1,"2027-08-10","餐饮",100,"甲"), rec(2,"2027-08-11","交通",50,"乙")]));
  const idsBefore = S.state.records.map(r=>r.id);
  const walletsBefore = JSON.stringify(S.state.wallets);
  const rawBefore = S.__storage.getItem("budget_term_v1");
  const undoBefore = S.undoDepth;

  /* 直接验事务语义: fn 抛错 → 数据整份回滚、异常照旧抛出、不压撤销步、不置待提交 */
  let msg = "";
  try{
    S.mutate(()=>{ S.state.records.push(rec(99,"2027-08-12","购物",9,"半截")); throw new Error("事务失败"); });
  }catch(e){ msg = e.message; }
  eq("M8.1 mutate 抛错时异常原样抛出", msg, "事务失败");
  eq("M8.2 抛错后记录整份回滚", S.state.records.map(r=>r.id), idsBefore);
  eq("M8.3 回滚不压撤销步", S.undoDepth, undoBefore);
  eq("M8.4 回滚不落盘", S.__storage.getItem("budget_term_v1"), rawBefore);

  /* 真实多步入口: 让"导入备份"在写 wallets 时炸掉 —— 设置/记录已改一半, 必须整体回滚 */
  S.state = new Proxy(S.state, {set(t,k,v){ if(k==="wallets") throw new Error("写钱包失败"); t[k]=v; return true; }});
  let failed = false;
  try{ S.restoreFromText(backupWith([rec(7,"2027-08-12","购物",777,"新账本")])); }
  catch(e){ failed = true; }
  ok("M8.5 导入中途失败会被抛出", failed, "");
  eq("M8.6 导入中途失败不留半更新(记录)", S.state.records.map(r=>r.id), idsBefore);
  eq("M8.7 导入中途失败不留半更新(钱包/设置)", JSON.stringify(S.state.wallets), walletsBefore);
  ok("M8.8 回滚后 state 是可用对象", typeof S.state.settings === "object" && Array.isArray(S.state.records), "");

  /* 成功路径不受影响: 仍然只压一步撤销 */
  const d0 = S.undoDepth;
  S.mutate(()=>{ S.state.records.push(rec(50,"2027-08-12","餐饮",10,"正常")); });
  eq("M8.9 事务成功仍压一步撤销", S.undoDepth, d0 + 1);
}

/* ===================== ⑫ 金额边界与统一口径 (v0.2.2) ===================== */
{
  const S = mk();
  const run = (cmd)=>{ S.clearTerm(); S.runCommand(cmd); return S.lines().join("\n"); };

  /* 负数 / 零 / 非数字 / 科学计数法: 一律当场拒绝, 一条都不落账 */
  for(const [cmd, label] of [["add -50 测试","负数"],["add 0 测试","零"],["add abc 测试","非数字"],
                             ["add 12abc 测试","数字+字母"],["add 1e2 测试","科学计数法"]]){
    const out = run(cmd);
    ok("AM1 add 拒绝"+label, /金额无效/.test(out) && S.state.records.length === 0, out.slice(-90));
  }
  /* r2 后不足 ¥0.01: 不能再落成 ¥0.00 的空记录(旧写法 numeric + amt<=0 会记进去) */
  for(const cmd of ["add 0.001 测试","add 0.004 测试","add 0.0049 测试"]){
    const out = run(cmd);
    ok("AM2 add 拒绝不足一分("+cmd+")", /金额无效/.test(out) && S.state.records.length === 0, out.slice(-90));
  }
  const out3 = run("add 0.005 测试");
  eq("AM3 add 0.005 四舍五入到 ¥0.01 可记",
     [S.state.records.length, S.state.records[0] && S.state.records[0].amount], [1, 0.01]);

  /* 千分位: 命令行与弹窗同一口径(半角/全角逗号都认) */
  const S2 = mk();
  S2.runCommand("add 1,200 测试");
  eq("AM4 add 接受千分位(半角)", [S2.state.records.length, S2.state.records[0] && S2.state.records[0].amount], [1, 1200]);
  const S3 = mk();
  S3.runCommand("add 1，200 测试");
  eq("AM5 add 接受千分位(全角)", S3.state.records[0] && S3.state.records[0].amount, 1200);

  /* update: 不足一分 / 负数拒绝且原金额不变; 千分位可填 */
  S3.clearTerm(); S3.runCommand("update 1 0.001 餐饮");
  ok("AM6 update 拒绝 0.001 且金额不变",
     /金额无效/.test(S3.lines().join("\n")) && S3.state.records[0] && S3.state.records[0].amount === 1200, S3.lines().join("|"));
  S3.clearTerm(); S3.runCommand("update 1 1,500 餐饮");
  eq("AM7 update 接受千分位", S3.state.records[0] && S3.state.records[0].amount, 1500);
  S3.clearTerm(); S3.runCommand("update 1 -5 餐饮");
  ok("AM8 update 拒绝负数且金额不变",
     /金额无效/.test(S3.lines().join("\n")) && S3.state.records[0] && S3.state.records[0].amount === 1500, S3.lines().join("|"));

  /* amort 总价 / recur 金额: 同一 parseAmount 口径 */
  const S4 = mk();
  S4.runCommand("amort 1,200 12月 会员费");
  eq("AM9 amort 接受千分位总价", [S4.state.records.length, S4.state.records[0] && S4.recTotal(S4.state.records[0])], [1, 1200]);
  S4.clearTerm(); S4.runCommand("amort 1 365 测试");
  ok("AM10 amort 每天不足 ¥0.01 被拒", /每天不足/.test(S4.lines().join("\n")) && S4.state.records.length === 1, S4.lines().join("|"));

  const S5 = mk();
  S5.runCommand("recur 1,200 测试 1月 月");
  eq("AM11 recur 接受千分位金额", [S5.state.records.length, S5.state.records[0] && S5.state.records[0].amount], [1, 1200]);
  S5.clearTerm(); S5.runCommand("recur 0.001 测试 1月 月");
  ok("AM12 recur 拒绝 0.001", /金额无效/.test(S5.lines().join("\n")) && S5.state.records.length === 1, S5.lines().join("|"));

  /* wallet add 初始金额: 允许 0, 认千分位, 负数 / 不足一分拒绝 */
  const S6 = mk();
  S6.clearTerm(); S6.runCommand("wallet add 奖金 1,000");
  const w6 = S6.state.wallets.find(w=>w.name === "奖金");
  ok("AM13 wallet add 初始金额接受千分位", !!w6 && S6.walletBalance(w6.id) === 1000, JSON.stringify(w6));
  S6.clearTerm(); S6.runCommand("wallet add 坏钱包 -5");
  ok("AM14 wallet add 拒绝负数初始金额",
     /初始金额无效/.test(S6.lines().join("\n")) && !S6.state.wallets.some(w=>w.name === "坏钱包"), S6.lines().join("|"));
  S6.clearTerm(); S6.runCommand("wallet add 坏钱包2 0.001");
  ok("AM15 wallet add 拒绝不足一分初始金额",
     /初始金额无效/.test(S6.lines().join("\n")) && !S6.state.wallets.some(w=>w.name === "坏钱包2"), S6.lines().join("|"));
  S6.clearTerm(); S6.runCommand("wallet add 零钱 0");
  const w0 = S6.state.wallets.find(w=>w.name === "零钱");
  ok("AM16 wallet add 初始金额 0 仍允许", !!w0 && S6.walletBalance(w0.id) === 0, JSON.stringify(w0));

  /* 弹窗预览与保存同一口径: 千分位输入预览也认得 */
  const S7 = mk();
  const d7 = (id)=>S7.__doc.getElementById(id);
  d7("b_daily").value = "1,200";
  S7.updateDailyHint();
  const hint = d7("b_daily_hint").textContent;
  ok("AM17 每日额度预览认千分位(保存后 ¥1200.00)", /保存后/.test(hint) && /1200\.00/.test(hint), hint);
}

/* ===================== ⑬ created 的读取点 (v0.2.2) ===================== */
{
  /* 补记: 记账日 08-01, 录入日(created) 冻结今天 08-30 → list 行才显示「创建:」 */
  const S = mk();
  S.runCommand("add 80 餐饮 补记 @2027-08-01");
  const r = S.state.records[0];
  eq("CR1 created=录入日, date=记账日", [r.created, r.date], ["2027-08-30","2027-08-01"]);
  S.clearTerm(); S.runCommand("list");
  ok("CR2 list 行显示「创建:录入日」(补记时)", /创建:2027-08-30/.test(S.lines().join("\n")), S.lines().join("|").slice(0,220));

  const S2 = mk();
  S2.runCommand("add 20 餐饮 今天");
  S2.clearTerm(); S2.runCommand("list");
  ok("CR3 当日记录 list 行不重复显示创建日", !/创建:/.test(S2.lines().join("\n")), S2.lines().join("|").slice(0,220));

  /* CSV 末列 created: 既有 13 列顺序不变, 新列追加在末尾 */
  const csv = S.buildLedgerCsv();
  const rows = csv.replace(/^\uFEFF/,"").split("\r\n").filter(Boolean);
  ok("CR4 CSV 表头末列是 created", /^(.*,indexInv,created)$/.test(rows[0]), rows[0]);
  ok("CR5 CSV 行末列写入 created", rows[1] && rows[1].endsWith(",2027-08-30"), rows[1]);

  ok("CR6 报告导出的逐笔记录含创建日", /创建:2027-08-30/.test(S.buildReportText(false)), "");
  ok("CR7 新记录仍写入 created(录入日)", /created:\s*todayYMD\(\)/.test(jsCode), "");
}

/* ===================== ⑭ 显式记录 id 分配器 (v0.2.2) ===================== */
{
  ok("ID1 唯一分配器 allocRecordId 存在且 makeRecord 经它取号",
     /function allocRecordId\(\)\{\s*state\.seq \+= 1;\s*return state\.seq;\s*\}/.test(jsCode)
     && /const id = allocRecordId\(\);/.test(jsCode), "");
  const bumps = (jsCode.match(/state\.seq\s*(\+=|\+\+|=\s*state\.seq\s*\+)/g) || []).length;
  eq("ID2 全文件只有一处 state.seq 自增(在 allocRecordId 内)", bumps, 1);

  const S = mk();
  S.runCommand("add 10 餐饮 一"); S.runCommand("add 20 餐饮 二"); S.runCommand("add 30 餐饮 三");
  eq("ID3 连续新增取号 1,2,3", S.state.records.map(r=>r.id), [1,2,3]);
  S.runCommand("del 2");
  S.runCommand("add 40 餐饮 四");
  eq("ID4 删除后不回收旧号", S.state.records.map(r=>r.id), [1,3,4]);

  const S2 = mk();
  S2.restoreFromText(backupWith([rec(9,"2027-08-10","餐饮",10,"旧号")]));
  S2.runCommand("add 50 餐饮 新");
  eq("ID5 导入后新记录从 max(seq, 最大 id)+1 起", S2.state.records.map(r=>r.id), [9,10]);
}

/* ===================== ⑮ 分区注释标题风格统一 (v0.2.2) ===================== */
{
  const srcLines = html.split(/\r?\n/);
  /* 顶部文件头是一个整块边框(首行只有装饰), 不算分区标题; 其余以 /* + 装饰 开头的行都是分区标题 */
  const banners = srcLines.filter(l => /^\s*\/\*\s*[=\-]{2,}/.test(l) && !/^\s*\/\*\s*=+\s*$/.test(l));
  ok("L7.1 分区标题注释数量 > 50(扫描有效)", banners.length > 50, String(banners.length));
  eq("L7.2 分区标题统一为 /* ===== 标题 ===== */ 一种写法",
     banners.filter(l => !/^\s*\/\* ===== .+ =====( \*\/)?$/.test(l)), []);
  ok("L7.3 不再有 /* --- / ---- / ------ 旧分区标题写法",
     !srcLines.some(l => /^\s*\/\*\s*-{2,}/.test(l)), "");
  ok("L7.4 注释正文未被误改(现象/原因/修复 段落仍在)",
     /现象/.test(html) && /原因/.test(html) && /修复/.test(html), "");
}

console.log("PASS " + pass + " / FAIL " + fails.length);
for(const f of fails) console.log("  ✗ " + f);
process.exit(fails.length? 1 : 0);
