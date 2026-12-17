// v0.2.3 周期编号专项护栏:
//   ① 周期编号(#N): 以账本起点(epoch)所在期为 #1, 与发放链(periodStartsUpTo)同一口径;
//   ② 顶栏「周期」列显示当前期号(周期#N), 值仍是起止日期; 改周期设置后编号跟着刷新;
//   ③ 「手动输日期」弹窗新增周期编号输入框: 输入后在提示区显示对应起止日期, 提交回灌 @周期#N;
//   ④ 命令通道 list / search / summary / chart / report 复用同一套 @周期#N 解析。
import fs from "node:fs";
import { loadApp } from "./app.mjs";
import { HTML_PATH, README_PATH } from "./env.mjs";

const html = fs.readFileSync(HTML_PATH, "utf8");
const readme = fs.readFileSync(README_PATH, "utf8");

let pass = 0; const fails = [];
function ok(name, cond, detail){ if(cond) pass++; else fails.push(name + (detail!==undefined? ("  >> " + detail) : "")); }
function eq(name, a, b){ ok(name, JSON.stringify(a)===JSON.stringify(b), "got " + JSON.stringify(a) + " want " + JSON.stringify(b)); }

/* 冻结时钟固定为 2027-08-30(见 tests/app.mjs) */
const TODAY = "2027-08-30";
const ROLL = { budget:1000, periodMode:"rolling", lengthDays:15, anchor:"2027-07-01", epoch:"2027-07-01" };
const RECS = [
  { id:1, amount:30, category:"餐饮", date:"2027-07-20", note:"二期" },
  { id:2, amount:50, category:"交通", date:"2027-08-30", note:"五期" },
];
function seed(settings, records){
  const S = loadApp({ seedStorage:{ budget_term_v1: JSON.stringify(
    { app:"budget_term", version:2, settings, seq:(records||[]).length, records:records||[] }) } });
  S.boot();
  return S;
}
function run(S, cmd){ S.clearTerm(); S.runCommand(cmd); return S.lines().join("\n"); }
function headerStat(S, labelPrefix){
  const bar = S.__doc.getElementById("statusbar");
  for(const d of (bar.children||[])){
    if(!String(d.className||"").includes("stat")) continue;
    const k = d.children && d.children[0];
    if(k && String(k.textContent||"").startsWith(labelPrefix)) return { k:k.textContent, v:String((d.children[1]||{}).textContent||"") };
  }
  return null;
}

/* ---------- 1. 滚动周期: 编号正算 / 逆算与发放链一致 ---------- */
{
  const S = seed(ROLL, []);
  const cur = S.currentPeriod();
  eq("PN1.1 滚动周期当前期起点", [cur.start, cur.end], ["2027-08-30", "2027-09-13"]);
  eq("PN1.2 当前期号 = 5 (账本起点 2027-07-01 为 #1)", S.periodIndex(cur.start), 5);
  eq("PN1.3 当前期号 = 发放链期数(同一口径)", S.periodIndex(cur.start), S.periodStartsUpTo(cur.start).length);

  const p2 = S.periodByIndex(2);
  eq("PN1.4 #2 反推起止", [p2.start, p2.end, p2.days], ["2027-07-16", "2027-07-30", 15]);
  eq("PN1.5 #2 标签", p2.label, "2027-07-16 ~ 2027-07-30");
  eq("PN1.6 #1 就是账本起点所在期", [S.periodByIndex(1).start, S.periodByIndex(1).end], ["2027-07-01", "2027-07-15"]);
  eq("PN1.7 #6 下一期(尚未开始)", [S.periodByIndex(6).start, S.periodByIndex(6).end], ["2027-09-14", "2027-09-28"]);
  for(let n=1; n<=6; n++){
    const p = S.periodByIndex(n);
    ok("PN1.8."+n+" #"+n+" 逆算后正算回到同一编号", S.periodIndex(p.start) === n && S.periodStartsUpTo(p.start).length === n,
       S.periodIndex(p.start)+" / "+S.periodStartsUpTo(p.start).length);
  }
  eq("PN1.9 编号越界(0 / 5001 / 非整数)返回 null",
     [S.periodByIndex(0), S.periodByIndex(5001), S.periodByIndex(2.5)].map(x=>x===null), [true, true, true]);
  ok("PN1.10 编号上限常量与发放链同量级", S.PERIOD_INDEX_MAX === 5000, String(S.PERIOD_INDEX_MAX));
}

/* ---------- 2. 按月周期(自然月 / 自定义月起日) / 起点吸附 ---------- */
{
  const M = seed({ budget:1000, periodMode:"month", monthStart:1, epoch:"2027-06-01" }, []);
  eq("PN2.1 自然月: 当前期号 #3 (6 月起)", M.periodIndex(M.currentPeriod().start), 3);
  eq("PN2.2 自然月: #2 = 2027-07-01 ~ 2027-07-31", [M.periodByIndex(2).start, M.periodByIndex(2).end, M.periodByIndex(2).days], ["2027-07-01", "2027-07-31", 31]);
  eq("PN2.3 自然月: #1 = 2027-06-01 ~ 2027-06-30", [M.periodByIndex(1).start, M.periodByIndex(1).end], ["2027-06-01", "2027-06-30"]);
  eq("PN2.4 自然月: #4 = 2027-09-01 ~ 2027-09-30", [M.periodByIndex(4).start, M.periodByIndex(4).end], ["2027-09-01", "2027-09-30"]);

  const C = seed({ budget:1000, periodMode:"month", monthStart:15, epoch:"2027-06-15" }, []);
  eq("PN2.5 月起日 15: 当前期号 #3", C.periodIndex(C.currentPeriod().start), 3);
  eq("PN2.6 月起日 15: #3 = 2027-08-15 ~ 2027-09-14", [C.periodByIndex(3).start, C.periodByIndex(3).end, C.periodByIndex(3).days], ["2027-08-15", "2027-09-14", 31]);
  eq("PN2.7 月起日 15: #1 = 2027-06-15 ~ 2027-07-14", [C.periodByIndex(1).start, C.periodByIndex(1).end], ["2027-06-15", "2027-07-14"]);

  /* 旧数据 / 改过周期的 epoch 不在新网格上 → 启动时 ensureEpoch 吸附后才编号 */
  const S = seed({ budget:1000, periodMode:"rolling", lengthDays:15, anchor:"2027-07-01", epoch:"2027-06-20" }, []);
  eq("PN2.8 起点吸附到周期边界(2027-06-16)", S.state.settings.epoch, "2027-06-16");
  eq("PN2.9 吸附后当前期号 = 6", S.periodIndex(S.currentPeriod().start), 6);
  eq("PN2.10 与发放链期数一致", S.periodStartsUpTo(S.currentPeriod().start).length, 6);
  eq("PN2.11 #6 起点 = 当前期起点", S.periodByIndex(6).start, "2027-08-30");

  /* 缺 epoch 的账本: 首次 ensureEpoch 把当前期起点落成账本起点 → 当前就是 #1 */
  const F = seed({ budget:1000, periodMode:"rolling", lengthDays:15, anchor:"2027-08-01" }, []);
  eq("PN2.12 缺 epoch → 当前期起点 = 账本起点", F.state.settings.epoch, "2027-08-16");
  eq("PN2.13 缺 epoch → 当前期 #1", F.periodIndex(F.currentPeriod().start), 1);
  eq("PN2.14 #1 起止", [F.periodByIndex(1).start, F.periodByIndex(1).end], ["2027-08-16", "2027-08-30"]);
}

/* ---------- 3. 顶栏「周期」显示周期编号 ---------- */
{
  const S = seed(ROLL, RECS);
  const st = headerStat(S, "周期#");
  ok("PN3.1 顶栏「周期」标签显示 周期#5", !!st && st.k === "周期#5", st ? st.k : "未找到");
  eq("PN3.2 顶栏「周期」值仍是起止日期", st ? st.v : "", "2027-08-30 ~ 2027-09-13");
  ok("PN3.3 仍保留独立「周期模式」列", !!headerStat(S, "周期模式"), "");

  /* 改周期设置后编号/日期跟着刷新(统一提交点 releaseHeader) */
  S.clearTerm();
  S.runCommand("config set period 7");
  const st2 = headerStat(S, "周期#");
  ok("PN3.4 改成 7 天滚动后顶栏编号刷新为 周期#9", !!st2 && st2.k === "周期#9", st2 ? st2.k : "未找到");
  eq("PN3.5 7 天滚动的当前期起止", st2 ? st2.v : "", "2027-08-26 ~ 2027-09-01");

  const M = seed({ budget:1000, periodMode:"month", monthStart:1, epoch:"2027-06-01" }, []);
  const stm = headerStat(M, "周期#");
  ok("PN3.6 按月模式顶栏显示 周期#3", !!stm && stm.k === "周期#3", stm ? stm.k : "未找到");
  eq("PN3.7 按月模式顶栏日期", stm ? stm.v : "", "2027-08-01 ~ 2027-08-31");
}

/* ---------- 4. 输入解析: 弹窗裸数字 / 命令引用 / 非法输入 ---------- */
{
  const S = seed(ROLL, []);
  for(const raw of ["2", "#2", "周期2", "周期#2", "第2期", "p2", "２", " 周期 # 2 "]){
    const r = S.periodRefInput(raw);
    ok("PN4.1 弹窗输入接受「"+raw+"」", r.ok === true && r.n === 2 && r.period && r.period.start === "2027-07-16", JSON.stringify(r));
  }
  eq("PN4.2 空输入 = 未填", [S.periodRefInput("").empty, S.periodRefInput("   ").empty, S.periodRefInput("").error], [true, true, ""]);
  for(const raw of ["abc", "2.5", "-1", "周期#x"]){
    const r = S.periodRefInput(raw);
    ok("PN4.3 非法格式「"+raw+"」给格式提示", r.ok === false && /周期编号格式/.test(r.error), r.error);
  }
  for(const raw of ["0", "5001"]){
    const r = S.periodRefInput(raw);
    ok("PN4.4 越界「"+raw+"」给范围提示", r.ok === false && /1~5000/.test(r.error), r.error);
  }
  eq("PN4.5 命令周期引用解析",
     ["周期#2", "#2", "p2", "第2期", "周期2"].map(x=>S.periodRefNo(x)), [2, 2, 2, 2, 2]);
  eq("PN4.6 命令引用不接受裸数字/普通日期/越界",
     ["2", "2027-07-16", "周期#0", "周期#5001", "周期"].map(x=>S.periodRefNo(x)), [null, null, null, null, null]);
}

/* ---------- 5. 命令通道: @周期#N 与 list/search/summary/chart/report 共用 ---------- */
{
  const S = seed(ROLL, RECS);
  const c2 = S.dateCondOf("@周期#2");
  eq("PN5.1 dateCondOf(@周期#2) → 整段区间", c2 && [c2.kind, c2.range.start, c2.range.end, c2.range.label],
     ["range", "2027-07-16", "2027-07-30", "周期#2 2027-07-16 ~ 2027-07-30"]);
  for(const alias of ["@#2", "@p2", "@第2期", "@周期2"]){
    const c = S.dateCondOf(alias);
    ok("PN5.2 别名 "+alias+" 与 @周期#2 等价", c && c.range && c.range.start === "2027-07-16" && c.range.end === "2027-07-30", JSON.stringify(c));
  }
  eq("PN5.3 @周期 仍是当前周期(不被编号规则覆盖)", S.dateCondOf("@周期").range.start, "2027-08-30");
  eq("PN5.4 裸数字 @2 不当周期(仍报无法识别)", [S.dateCondOf("@2"), S.dateCondOf("@周期#0"), S.dateCondOf("@周期#5001")], [null, null, null]);

  const base = run(S, "list @周期#2");
  ok("PN5.5 list @周期#2 只命中该期记录", base.includes("二期") && !base.includes("五期"), base.slice(0,200));
  ok("PN5.6 list @周期#2 标题带 周期#2 起止", base.includes("周期#2 2027-07-16 ~ 2027-07-30"), base.split("\n").slice(0,4).join(" | "));
  const baseOut = base.split("\n").slice(1).join("\n");     // 去掉首行命令回显, 只比输出
  for(const alias of ["list @#2", "list @p2", "list @第2期"]){
    eq("PN5.7 "+alias+" 与 list @周期#2 同一结果", run(S, alias).split("\n").slice(1).join("\n"), baseOut);
  }
  const curList = run(S, "list @周期#5");
  ok("PN5.8 list @周期#5 命中当前期记录", curList.includes("五期") && !curList.includes("二期"), curList.slice(0,200));
  ok("PN5.9 list @2 仍按非法日期条件提示", /无法识别的日期条件/.test(run(S, "list @2")), "");

  const s2 = run(S, "search @周期#2");
  ok("PN5.10 search @周期#2 按该周期窗口筛选", s2.includes("二期") && !s2.includes("五期") && s2.includes("周期#2"), s2.slice(0,240));

  const rep = run(S, "report @周期#2");
  ok("PN5.11 report @周期#2 标题用该期区间", rep.includes("周期#2 2027-07-16 ~ 2027-07-30"), rep.split("\n").slice(0,4).join(" | "));
  ok("PN5.12 report @周期#2 的本期消费 = ¥30.00", /本期消费\s+¥30\.00/.test(rep), rep.split("\n").find(l=>/本期消费/.test(l)));
  const sum = run(S, "summary @周期#2");
  ok("PN5.13 summary @周期#2 同一窗口", sum.includes("周期#2 2027-07-16 ~ 2027-07-30"), sum.split("\n").slice(0,4).join(" | "));

  const pc = S.parseChartArgs(["@周期#2"]);
  eq("PN5.14 parseChartArgs(@周期#2) → periodref", [pc.kind, pc.ref, pc.bad], ["periodref", "周期#2", null]);
  eq("PN5.15 resolveWindow 周期窗口 名称/起止", (()=>{ const w = S.resolveWindow("periodref", "周期#2", null); return [w.name, w.win.start, w.win.end, w.isDay]; })(),
     ["周期#2 2027-07-16 ~ 2027-07-30", "2027-07-16", "2027-07-30", false]);
  eq("PN5.16 resolveWindow(周期 ref + 空 kind) 同口径", S.resolveWindow("", "周期#2", null).name, "周期#2 2027-07-16 ~ 2027-07-30");
  ok("PN5.17 周期参数不能搭配 day/week/month 窗口关键字", !!S.parseChartArgs(["day", "@周期#2"]).bad && !!S.parseChartArgs(["month", "@周期#2"]).bad,
     S.parseChartArgs(["day", "@周期#2"]).bad);
  const sumArgs = S.parseSummaryArgs(["@周期#2", "餐饮"]);
  eq("PN5.18 summary 也复用同一份 ref 解析", [sumArgs.ref, sumArgs.cat], ["周期#2", "餐饮"]);
  ok("PN5.19 report 非法周期引用给用法提示", /用法: report/.test(run(S, "report @周期#0")), "");
}

/* ---------- 6. 「手动输日期」弹窗: 周期输入框 + 提示区显示对应日期 ---------- */
{
  const S = seed(ROLL, RECS);
  const d = S.__doc;
  ok("PN6.1 弹窗 HTML 里有 d_period 输入框", /<input id="d_period"[^>]*>/.test(html), "");
  ok("PN6.2 弹窗标签写明周期编号", /或 周期编号/.test(html), "");

  S.openDateModal("list");
  eq("PN6.3 标题说明支持周期", d.getElementById("d_title").textContent, "按日期 / 月份 / 周期查看消费");
  eq("PN6.4 打开时清空周期输入", d.getElementById("d_period").value, "");
  ok("PN6.5 占位提示带出当前期号", /如 5（当前周期）/.test(d.getElementById("d_period").placeholder), d.getElementById("d_period").placeholder);

  /* 输入周期 → 提示区显示该编号对应的日期 */
  d.getElementById("d_period").value = "2";
  S.updateDatePreview();
  const hint2 = d.getElementById("d_hint").textContent;
  ok("PN6.6 提示区显示 周期#2 对应日期", hint2.includes("周期#2 对应日期: 2027-07-16 ~ 2027-07-30"), hint2);
  ok("PN6.7 提示区标注共 15 天 · 已结束", hint2.includes("共 15 天 · 已结束"), hint2);
  ok("PN6.8 预览显示 list @周期#2", /将执行:\s+list @周期#2$/.test(d.getElementById("d_preview").textContent), d.getElementById("d_preview").textContent);
  ok("PN6.9 合法周期提示不是错误态", !d.getElementById("d_hint").classList.contains("bad"), "");

  d.getElementById("d_period").value = "5";
  S.updateDatePreview();
  ok("PN6.10 当前期标注「当前周期」", d.getElementById("d_hint").textContent.includes("共 15 天 · 当前周期"), d.getElementById("d_hint").textContent);
  ok("PN6.11 预览显示 list @周期#5", /将执行:\s+list @周期#5$/.test(d.getElementById("d_preview").textContent), d.getElementById("d_preview").textContent);

  d.getElementById("d_period").value = "6";
  S.updateDatePreview();
  ok("PN6.12 未来期标注「尚未开始」", d.getElementById("d_hint").textContent.includes("2027-09-14 ~ 2027-09-28") && d.getElementById("d_hint").textContent.includes("尚未开始"),
     d.getElementById("d_hint").textContent);

  /* 日期/月份优先于周期, 但周期对应日期仍显示在提示区 */
  d.getElementById("d_date").value = "2027-08-18";
  d.getElementById("d_period").value = "2";
  S.updateDatePreview();
  ok("PN6.13 同时填日期与周期 → 预览仍用日期", /将执行:\s+list @2027-08-18$/.test(d.getElementById("d_preview").textContent), d.getElementById("d_preview").textContent);
  ok("PN6.14 同时填日期时提示区仍给出周期对应日期并说明优先级",
     d.getElementById("d_hint").textContent.includes("周期#2 对应日期: 2027-07-16 ~ 2027-07-30") && d.getElementById("d_hint").textContent.includes("优先"),
     d.getElementById("d_hint").textContent);

  d.getElementById("d_date").value = "";
  d.getElementById("d_month").value = "2027-07";
  S.updateDatePreview();
  ok("PN6.15 同时填月份与周期 → 预览用月份", /将执行:\s+list @2027-07$/.test(d.getElementById("d_preview").textContent), d.getElementById("d_preview").textContent);
  ok("PN6.16 同时填月份时提示区仍给出周期对应日期", d.getElementById("d_hint").textContent.includes("周期#2 对应日期: 2027-07-16 ~ 2027-07-30"), d.getElementById("d_hint").textContent);

  d.getElementById("d_month").value = "";
  d.getElementById("d_period").value = "abc";
  S.updateDatePreview();
  ok("PN6.17 非法周期编号在提示区黄色报错", d.getElementById("d_hint").classList.contains("bad") && /周期编号格式/.test(d.getElementById("d_hint").textContent), d.getElementById("d_hint").textContent);
  ok("PN6.18 非法周期编号不显示将执行命令", /请先填写/.test(d.getElementById("d_preview").textContent), d.getElementById("d_preview").textContent);
  d.getElementById("d_period").value = "0";
  S.updateDatePreview();
  ok("PN6.19 越界周期编号报范围错误", d.getElementById("d_hint").classList.contains("bad") && /1~5000/.test(d.getElementById("d_hint").textContent), d.getElementById("d_hint").textContent);

  /* 失焦归一化: 周期2 → #2 */
  d.getElementById("d_period").value = "周期2";
  d.getElementById("d_period").dispatch("blur", {});
  eq("PN6.20 失焦归一成 #2", d.getElementById("d_period").value, "#2");
  ok("PN6.21 归一后提示区仍显示对应日期", d.getElementById("d_hint").textContent.includes("周期#2 对应日期: 2027-07-16 ~ 2027-07-30"), d.getElementById("d_hint").textContent);

  /* 提交 → 回灌 list @周期#2 并真正按该周期筛选 */
  S.clearTerm();
  S.applyDateModal();
  ok("PN6.22 提交回灌 list @周期#2", /list @周期#2/.test(S.lines()[0]), S.lines()[0]);
  const out = S.lines().join("\n");
  ok("PN6.23 提交后输出只含该期记录", out.includes("二期") && !out.includes("五期"), out.slice(0,200));
  ok("PN6.24 提交后关闭弹窗", !d.getElementById("dateWrap").classList.contains("open"), "");

  /* report 目标 + 类别: report 餐饮 @周期#2 */
  S.openDateModal("report");
  eq("PN6.25 report 目标标题", d.getElementById("d_title").textContent, "按日期 / 月份 / 周期生成总结与图表");
  eq("PN6.26 重新打开时周期输入已清空", d.getElementById("d_period").value, "");
  d.getElementById("d_period").value = "#2";
  d.getElementById("d_cat").value = "餐饮";
  S.updateDatePreview();
  ok("PN6.27 report 目标预览", /将执行:\s+report 餐饮 @周期#2$/.test(d.getElementById("d_preview").textContent), d.getElementById("d_preview").textContent);
  S.clearTerm();
  S.applyDateModal();
  ok("PN6.28 提交回灌 report 餐饮 @周期#2", /report 餐饮 @周期#2/.test(S.lines()[0]), S.lines()[0]);
  ok("PN6.29 report 输出标题用该周期区间", S.lines().join("\n").includes("周期#2 2027-07-16 ~ 2027-07-30"), S.lines().join("\n").slice(0,300));

  /* 回车直接提交 */
  S.openDateModal("list");
  d.getElementById("d_period").value = "2";
  d.getElementById("d_period").dispatch("keydown", { key:"Enter" });
  ok("PN6.30 周期输入框回车直接提交", /list @周期#2/.test(S.lines()[S.lines().length-1]) || S.lines().join("\n").includes("list @周期#2"), S.lines().slice(-2).join(" | "));

  /* 三样都不填 → 阻止提交并提示 */
  S.openDateModal("list");
  S.applyDateModal();
  ok("PN6.31 都不填时提示至少填一项", /请至少填写「日期」「月份」或「周期」/.test(d.getElementById("d_hint").textContent), d.getElementById("d_hint").textContent);
  ok("PN6.32 都不填时弹窗不关闭", d.getElementById("dateWrap").classList.contains("open"), "");

  /* 非法周期阻止提交 */
  d.getElementById("d_period").value = "5001";
  S.applyDateModal();
  ok("PN6.33 非法周期阻止提交并保持弹窗", d.getElementById("dateWrap").classList.contains("open") && /1~5000/.test(d.getElementById("d_hint").textContent),
     d.getElementById("d_hint").textContent);
}

/* ---------- 7. 文档同步 ---------- */
{
  ok("PN7.1 README 记录了周期编号/手动输周期", /周期#N|周期#23/.test(readme) && /周期编号/.test(readme), "");
  ok("PN7.2 README 命令表记录 @周期#N", /@周期#/.test(readme), "");
}

console.log("PASS " + pass + " / FAIL " + fails.length);
for(const f of fails) console.log("  ✗ " + f);
process.exit(fails.length ? 1 : 0);
