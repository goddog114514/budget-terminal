// v0.1.3 仅记账模式(不设预算)专项护栏:
//   A 预算=0 的语义 / 归一化 / 持久化 · B 命令入口(budget off / default 0 / config set budget 0)
//   C 应投停用且历史数据不丢 · D 顶栏 / 预算页 / 总结 / 导出 / 预测 / 资产
//   E 设置页与「配置预算」弹窗 · F 消费口径一致与预算模式回归 · G 版本与文档
import fs from "node:fs";
import { loadApp } from "./app.mjs";
import { HTML_PATH, README_PATH } from "./env.mjs";

const html = fs.readFileSync(HTML_PATH, "utf8");
const readme = fs.readFileSync(README_PATH, "utf8");

let pass = 0; const fails = [];
function ok(name, cond, detail){ if(cond) pass++; else fails.push(name + (detail!==undefined? ("  >> "+detail) : "")); }
function eq(name, a, b){ ok(name, JSON.stringify(a)===JSON.stringify(b), "got "+JSON.stringify(a)+" want "+JSON.stringify(b)); }
const mk = (opts) => { const S = loadApp(opts); S.boot(); return S; };
const $ = (S, id) => S.__doc.getElementById(id);
const run = (S, c) => { S.clearTerm(); S.runCommand(c); return S.lines().join("\n"); };
const has = (s, sub) => String(s||"").indexOf(sub) >= 0;
const barText = (S) => String(($(S,"statusbar")||{}).textContent || "");

/* ================= A. 预算=0 的语义 / 归一化 ================= */
{
  const S = mk();
  eq("A1 默认账本是预算模式", [S.state.settings.budget, S.budgetOn(), S.budgetModeLabel()], [1000, true, "预算模式"]);
  eq("A2 normalizeSettings 接受 0 = 未设预算", S.normalizeSettings({ budget:0 }).budget, 0);
  eq("A3 0.001 会被舍成 0 仍判非法 → 回落默认(不静默切模式)", S.normalizeSettings({ budget:0.001 }).budget, 1000);
  eq("A4 缺失 / 非数字 / 负数 一律回落默认", [
    S.normalizeSettings({}).budget,
    S.normalizeSettings({ budget:"x" }).budget,
    S.normalizeSettings({ budget:-5 }).budget,
  ], [1000, 1000, 1000]);

  S.state.settings.budget = 0;
  eq("A5 预算 0 → 仅记账模式", [S.budgetOn(), S.budgetModeLabel()], [false, "仅记账模式"]);
  eq("A6 仅记账模式 effectiveBudget 恒为 0", S.effectiveBudget(S.currentPeriod()), 0);
  eq("A7 仅记账模式 grantedTotal 为 0", S.grantedTotal(), 0);
  S.state.settings.periodBudget = { [S.currentPeriod().start]: 500 };
  eq("A8 默认 0 时当期覆盖不生效", S.effectiveBudget(S.currentPeriod()), 0);
  eq("A9 覆盖键仍保留在 settings(切回预算即恢复)", S.state.settings.periodBudget[S.currentPeriod().start], 500);
  S.state.settings.budget = 1200;
  eq("A10 切回预算模式后当期覆盖立即生效", S.effectiveBudget(S.currentPeriod()), 500);
}

/* A11–A13 落盘与重启 */
{
  const S = mk();
  run(S, "budget off");
  eq("A11 budget off 写入 state", S.state.settings.budget, 0);
  eq("A12 落盘为 0", JSON.parse(S.__storage.getItem("budget_term_v1")).settings.budget, 0);
  const L = loadApp({ seedStorage: { budget_term_v1: S.__storage.getItem("budget_term_v1") } });
  L.boot();
  eq("A13 重启后仍是仅记账模式", [L.state.settings.budget, L.budgetOn()], [0, false]);
}

/* ================= B. 命令入口 ================= */
{
  const S = mk();
  run(S, "add 100 餐饮 午餐");
  let o = run(S, "budget");
  ok("B1 预算模式的 budget 有发放/应投", has(o,"本期发放") && has(o,"应投合计"));

  o = run(S, "budget off");
  ok("B2 budget off 明确提示仅记账模式", has(o,"仅记账模式"));
  eq("B3 默认预算清 0", S.state.settings.budget, 0);

  o = run(S, "budget");
  ok("B4 仅记账的 budget 只报消费侧", has(o,"记账模式") && has(o,"本期消费") && has(o,"本期日均") && has(o,"今日消费"));
  ok("B5 不含发放 / 应投合计 / 可用余额", !has(o,"本期发放") && !has(o,"应投合计") && !has(o,"累计可用余额"));

  o = run(S, "budget default 1200");
  eq("B6 budget default 数值恢复预算模式", [S.state.settings.budget, S.budgetOn()], [1200, true]);
  ok("B7 恢复后 budget 重新有发放行", has(run(S,"budget"), "本期发放"));

  o = run(S, "budget default 0");
  eq("B8 budget default 0 等价于取消预算", S.state.settings.budget, 0);
  ok("B9 default 0 也走仅记账输出", has(o,"仅记账模式") && has(run(S,"budget"), "记账模式"));

  run(S, "budget default 1200");
  o = run(S, "config set budget 0");
  eq("B10 config set budget 0 进入仅记账", S.state.settings.budget, 0);
  ok("B11 config set budget 0 有确认提示", has(o,"仅记账模式"));

  run(S, "budget default 1200");
  o = run(S, "config set budget off");
  eq("B12 config set budget off 同样生效", S.state.settings.budget, 0);

  run(S, "budget default 1200");
  o = run(S, "set budget 0");
  eq("B13 旧写法 set budget 0 兼容", S.state.settings.budget, 0);

  run(S, "budget default 1200");
  o = run(S, "budget set 0");
  ok("B14 budget set 0 被拒绝(改当期不等于切模式)", has(o,"budget off") && S.state.settings.budget === 1200);

  run(S, "budget off");
  o = run(S, "budget set 800");
  ok("B15 仅记账下 budget set 被拒绝", has(o,"仅记账模式") && !S.state.settings.periodBudget[S.currentPeriod().start]);

  o = run(S, "budget reset");
  ok("B16 仅记账下 budget reset 说明无覆盖可取消", has(o,"仅记账模式"));

  o = run(S, "config set budget 0.001");
  ok("B17 0.001 仍被拒绝(不静默切模式)", has(o,"用法") && S.state.settings.budget === 0);

  o = run(S, "budget default abc");
  eq("B18 非数字预算被拒绝且不改状态", [has(o,"用法"), S.state.settings.budget], [true, 0]);
}

/* ================= C. 应投停用 / 历史数据不丢 ================= */
{
  const S = mk();
  run(S, "budget off");
  run(S, "add 100 餐饮 午餐");
  const r = S.state.records[S.state.records.length-1];
  eq("C1 仅记账新增记录应投恒为 0", [r.mm, r.idx, r.moneyInv, r.indexInv], [0, 0, 0, 0]);
  const oAdd = run(S, "add 10 餐饮 加餐");
  ok("C2 add 回执不写占用/应投", !has(oAdd,"占用预算") && !has(oAdd,"应投货币"));
  ok("C3 add 回执说明仅记账", has(oAdd,"仅记账模式"));

  const oAm = run(S, "amort 300 30 房租 租房");
  ok("C4 amort 回执不再宣称投资按总价记", !has(oAm,"投资不分摊") && has(oAm,"仅记账模式"));
  eq("C5 amort 记录应投为 0", S.state.records[S.state.records.length-1].mm, 0);

  const oFore = run(S, "forecast");
  ok("C6 forecast 只推消费节奏", has(oFore,"期末预测消费") && !has(oFore,"剩余可消费") && !has(oFore,"本期消费额度"));

  const oPay = run(S, "pay 1 all");
  ok("C7 仅记账下 pay 被拒绝", has(oPay,"仅记账模式"));
  eq("C8 pay 未改动任何已投金额", S.state.records.filter(x=>x.moneyInv||x.indexInv).length, 0);
  const oFull = run(S, "pay full");
  ok("C9 pay full 同样被拒绝", has(oFull,"仅记账模式"));

  const oCat = run(S, "set category 餐饮 300");
  ok("C10 仅记账下不能配置类别额度", has(oCat,"仅记账模式") && Object.keys(S.state.settings.categoryBudget).length===0);
  ok("C11 set category 查看仍可用且标注模式", has(run(S,"set category"), "仅记账模式"));
  /* 历史额度保留在 settings 里, 但仅记账模式不产生预警; 同一份额度切回预算模式就该报警 */
  S.state.settings.categoryBudget = { 餐饮: 50 };
  eq("C12 仅记账下类别预警为空(即使已有历史额度且已超)", S.catAlertList(S.currentPeriod()), []);
  S.state.settings.budget = 1000;
  ok("C12b 切回预算模式后同一份额度会产生预警", S.catAlertList(S.currentPeriod()).length === 1);
  S.state.settings.budget = 0;
}

/* C13–C16 历史应投 / 已投在切到仅记账后不被清掉 */
{
  const seed = { budget_term_v1: JSON.stringify({
    settings: { budget:0 }, seq: 1,
    records: [{ id:1, amount:100, category:"餐饮", note:"旧账", date:"2027-08-01",
                mm:11.76, idx:1.81, moneyInv:5, indexInv:0 }]
  })};
  const S = loadApp({ seedStorage: seed }); S.boot();
  const h = S.state.records[0];
  eq("C13 加载仅记账账本保留历史应投", [h.mm, h.idx], [11.76, 1.81]);
  eq("C14 保留已投金额(不被夹成 0)", [h.moneyInv, h.indexInv], [5, 0]);
  const oList = run(S, "list");
  ok("C15 历史行仍显示应投与状态", has(oList,"应投货币") && has(oList,"部分"));
  const oPay = run(S, "pay 1 none");
  ok("C16 仅记账不执行投资标记", has(oPay,"仅记账模式") && S.state.records[0].moneyInv === 5);
  run(S, "budget default 1200");
  eq("C17 切回预算模式后已投金额仍在", S.state.records[0].moneyInv, 5);
  ok("C18 切回预算模式后应投/已投重新显示", has(run(S,"list"), "已投货币"));
}

/* ================= D. 顶栏 / 预算页 / 总结 / 导出 ================= */
{
  const S = mk();
  run(S, "wallet in 默认钱包 500 启动");
  run(S, "budget off");
  run(S, "add 100 餐饮 午餐");

  const tb = barText(S);
  ok("D1 顶栏不再有应投/已投/可用/总资产", !has(tb,"应投") && !has(tb,"已投货币") && !has(tb,"可用余额") && !has(tb,"总资产"));
  ok("D2 顶栏改为消费/笔数/钱包", has(tb,"本期消费") && has(tb,"本期笔数") && has(tb,"钱包余额合计"));
  ok("D3 顶栏不再显示发放进度", !has(tb,"发放进度"));
  eq("D4 理财条整条收起", $(S,"investbar").style.display, "none");

  const oBudget = run(S, "budget");
  ok("D5 budget 页显示今日消费与钱包合计", has(oBudget,"今日消费") && has(oBudget,"钱包余额合计"));
  ok("D6 budget 页不再有进度条与换算", !has(oBudget,"本期发放进度") && !has(oBudget,"换算口径"));

  const oSum = run(S, "summary");
  ok("D7 summary 标题改为记账总结", has(oSum,"记账总结"));
  ok("D8 summary 只报消费侧", has(oSum,"窗口总消费") && !has(oSum,"本期发放") && !has(oSum,"本期结余") && !has(oSum,"累计可用余额"));
  ok("D9 summary 不再列未投资清单", !has(oSum,"未完全投资"));

  const oChart = run(S, "chart");
  ok("D10 chart 不报参考发放额度/使用率", !has(oChart,"参考发放额度") && !has(oChart,"预算使用率"));
  ok("D11 chart 仍有消费明细", has(oChart,"数据明细") && has(oChart,"窗口总消费"));
  ok("D12 chart 明说不画参考线", has(oChart,"不画参考线") || has(oChart,"仅记账"));

  const oReport = run(S, "report");
  ok("D13 report 合并入口同样无预算行", !has(oReport,"预算使用率") && has(oReport,"总结与图表"));

  const txt = S.buildReportText(false);
  ok("D14 导出无「本期发放总预算」", !has(txt,"本期发放总预算"));
  ok("D15 导出写明仅记账模式", has(txt,"仅记账"));
  ok("D16 导出不含自动投资换算段", !has(txt,"自动投资换算"));
  ok("D17 导出逐笔记录不写一串 ¥0.00 应投", !has(txt,"应投货币¥0.00"));

  const oAssets = run(S, "assets 5");
  ok("D18 assets 现金口径改为钱包余额合计", has(oAssets,"钱包余额合计(现金)") && has(oAssets,"¥400.00"));

  const oList = run(S, "list");
  ok("D19 仅记账新记录行不显示应投", !has(oList,"应投货币"));
  ok("D20 行内只留编辑按钮", has(oList,"✎ 编辑") && !has(oList,"标记已投资"));

  const oFore = run(S, "forecast");
  ok("D21 forecast 不含额度/结余", !has(oFore,"本期消费额度") && !has(oFore,"预计结余") && !has(oFore,"预计超支"));
}

/* ================= E. 设置页 / 配置弹窗 ================= */
{
  const S = mk();
  run(S, "budget off");
  ok("E1 liveBudget 标注仅记账", has(S.liveBudget(), "仅记账"));
  ok("E2 liveCategory 标注不可配置", has(S.liveCategory(), "不可配置"));
  ok("E3 liveInvest 标注不生效", has(S.liveInvest(), "不生效"));

  S.fillBudgetModal();
  eq("E4 仅记账下预算输入框留空", $(S,"b_amt").value, "");
  ok("E5 弹窗提示说明仅记账模式", has($(S,"b_hint").textContent, "仅记账"));

  const oCfg = run(S, "config");
  ok("E6 config 输出标注仅记账模式", has(oCfg,"仅记账模式"));
  ok("E7 config 不再显示 ¥0.00 的默认预算", !has(oCfg,"默认周期预算: ¥0.00") && has(oCfg,"未设置"));
  ok("E8 config 的类别余额标注不可配置", has(oCfg,"没有预算池可分") || has(oCfg,"设置预算后可用"));

  run(S, "budget default 1200");
  S.fillBudgetModal();
  eq("E9 预算模式回填当期预算", String($(S,"b_amt").value), "1200");
  $(S,"b_off").click();
  eq("E10 「不设预算」按钮回灌 budget off", S.state.settings.budget, 0);
  S.undo();
  eq("E11 撤销后回到预算模式", S.state.settings.budget, 1200);
}

/* ================= F. 口径一致 / 预算模式回归 ================= */
{
  const A = mk();
  run(A, "add 100 餐饮 午餐");
  const B = mk();
  run(B, "budget off");
  run(B, "add 100 餐饮 午餐");
  eq("F1 取消预算不改消费口径", [A.periodSnapshot().consumption, B.periodSnapshot().consumption], [100, 100]);
  ok("F2 预算模式仍产生应投", A.state.records[0].mm > 0);
  eq("F3 仅记账模式应投为 0", B.state.records[0].mm, 0);

  const st = B.periodSnapshot();
  const amt = "¥"+B.money(st.consumption);
  ok("F4 budget 与 summary 的消费金额一致",
     has(run(B,"budget"), amt) && has(run(B,"summary"), amt));
  ok("F5 顶栏与 summary 的笔数一致", has(barText(B), st.rows.length+" 笔") && has(run(B,"summary"), String(st.rows.length)));

  run(B, "budget default 1000");
  ok("F6 恢复预算后顶栏回到应投/可用", has(barText(B),"应投") && has(barText(B),"可用余额(含结转)"));
  eq("F7 恢复预算后理财条重新出现", $(B,"investbar").style.display, "");
}

/* ================= G. 版本 / 文档 / 规范 ================= */
{
  const S = mk();
  eq("G1 APP_VERSION = v0.2.0", S.APP_VERSION, "v0.2.0");
  ok("G2 README 有 v0.2.0 更新记录", has(readme, "### v0.2.0"));
  ok("G3 help 能查到 budget off", has(run(S,"help"), "budget off"));
  ok("G4 index.html 注释里不写版本号", !/\/\*[\s\S]{0,200}?v0\.1\.4/.test(html));
  ok("G5 README 命令参考写明 0 = 取消预算", has(readme, "仅记账"));
}

console.log(`PASS ${pass} / FAIL ${fails.length}`);
for(const f of fails) console.log("  ✗ " + f);
process.exit(fails.length ? 1 : 0);
