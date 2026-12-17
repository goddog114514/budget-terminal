// 真实浏览器冒烟(可重跑): 把 index.html 放进无头 Edge/Chrome, 用真实输入事件跑一遍
// 本次改动的用户路径, 再从 --dump-dom 里读回探针结果。
//   - 金额边界: add 0.001 拒绝 / add 1,200 接受 / update 0.001 拒绝 / update 1,500 接受
//   - 补记记录在 list 行里显示「创建:录入日」
//   - 类别候选菜单(自绘浮层): 点「记一笔」→ 聚焦类别即展开、文字=类别名、可滚动且自身滚动不关闭、
//     ↓+Enter 选中回填(不提交表单)、鼠标点候选回填并收起、浮层容器不拦 mousedown(滚动条可拖)
//   - 周期编号: 顶栏「周期#N」; 「手动输日期」弹窗输入周期编号 → 提示区显示对应日期 → 提交回灌 list @周期#N
//   - 适配性: 1400 与 520 两种宽度都没有横向溢出
// 用法: node tests/browser-smoke.mjs        (找不到浏览器时以退出码 2 结束并说明原因)
// 可用环境变量 BT_BROWSER 指定浏览器可执行文件路径。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { HTML_PATH } from "./env.mjs";

function findBrowser(){
  if(process.env.BT_BROWSER && fs.existsSync(process.env.BT_BROWSER)) return process.env.BT_BROWSER;
  const cands = process.platform === "win32"
    ? ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
       "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
       "C:/Program Files/Google/Chrome/Application/chrome.exe",
       "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"]
    : process.platform === "darwin"
      ? ["/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
         "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
      : ["/usr/bin/microsoft-edge", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  for(const p of cands) if(fs.existsSync(p)) return p;
  return null;
}

const browser = findBrowser();
if(!browser){
  console.log("SKIP 未找到 Edge/Chrome, 可用 BT_BROWSER 指定浏览器路径后重跑");
  process.exit(2);
}

const html = fs.readFileSync(HTML_PATH, "utf8");
if(!html.includes("</body>")) throw new Error("index.html 缺少 </body>");

/* 探针只走用户能看到的东西: 在 #cmdline 上派发真实 keydown(Enter), 读 #term 文本与 DOM 状态 */
const probe = `
<script>
window.addEventListener("load", function(){
  var res = {};
  try{
    var inp = document.getElementById("cmdline");
    var term = document.getElementById("term");
    var run = function(c){ inp.value = c; inp.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true})); };
    var txt = function(){ return term.textContent; };
    run("cls");
    run("add 0.001 测试");
    res.reject_cent = /金额无效/.test(txt());
    run("cls");
    run("add 1,200 测试");
    res.accept_comma = /1200\\.00/.test(txt()) && !/金额无效/.test(txt());
    run("cls");
    run("update 1 0.001 测试");
    res.update_cent_rejected = /金额无效/.test(txt());
    run("cls");
    run("update 1 1,500 测试");
    res.update_comma = /1500\\.00/.test(txt());
    run("add 80 餐饮 补记 @2027-08-01");
    run("cls");
    run("list");
    res.list_created = /创建:/.test(txt());
    run("set theme ubuntu");
    res.theme = document.documentElement.getAttribute("data-theme") || "default";
    /* 记一笔 → 类别候选菜单 */
    var openBtn = document.querySelector('[data-action="open-add"]');
    if(openBtn) openBtn.click();
    res.modal_open = document.getElementById("addWrap").classList.contains("open");
    var catInp = document.getElementById("add_cat");
    var pop = document.getElementById("catPop");
    var opts = function(){ return (pop && pop.querySelectorAll) ? Array.prototype.slice.call(pop.querySelectorAll(".catopt")) : []; };
    catInp.focus();
    var o0 = opts();
    res.pop_open = !!pop && pop.hidden === false;
    res.cat_opts = o0.length;
    res.cat_text_ok = o0.length > 0 && o0.every(function(b){ return !!b.dataset.cat && b.textContent === b.dataset.cat; });
    /* 浮层容器(含滚动条区域)不拦 mousedown → 滚动条可拖动; 候选项拦下 → 不抢输入框焦点 */
    var mdPop = new MouseEvent("mousedown", {bubbles:true, cancelable:true});
    if(pop) pop.dispatchEvent(mdPop);
    res.pop_mousedown_ok = mdPop.defaultPrevented === false;
    var mdOpt = new MouseEvent("mousedown", {bubbles:true, cancelable:true});
    if(o0[0]) o0[0].dispatchEvent(mdOpt);
    res.opt_mousedown_ok = !!o0[0] && mdOpt.defaultPrevented === true;
    /* 浮层自身滚动不关闭自己; 且内容超出时确实可滚 */
    if(pop){ pop.scrollTop = 30; pop.dispatchEvent(new Event("scroll")); }
    res.pop_scroll_keeps_open = !!pop && pop.hidden === false;
    res.pop_scrollable = !!pop && pop.scrollHeight > pop.clientHeight && pop.scrollTop > 0;
    /* 键盘: ↓ 高亮首个 + Enter 选中回填(不能触发提交) */
    catInp.dispatchEvent(new KeyboardEvent("keydown", {key:"ArrowDown", bubbles:true, cancelable:true}));
    catInp.dispatchEvent(new KeyboardEvent("keydown", {key:"Enter", bubbles:true, cancelable:true}));
    res.kb_picked = o0.length > 0 && catInp.value === o0[0].dataset.cat;
    res.kb_closed = !!pop && pop.hidden === true;
    res.modal_still_open = document.getElementById("addWrap").classList.contains("open");
    /* 清空后再点开输入框, 鼠标点第二个候选 */
    catInp.value = "";
    catInp.click();
    var o1 = opts();
    if(o1[1]) o1[1].click();
    res.click_picked = o1.length > 1 && catInp.value === o1[1].dataset.cat;
    res.click_closed = !!pop && pop.hidden === true;
    /* 顶栏「周期」列显示当前期号(新建账本账本起点=当前期 → 周期#1) */
    var stats = Array.prototype.slice.call(document.querySelectorAll("#statusbar .stat"));
    var pStat = stats.filter(function(s){ var k = s.querySelector(".k"); return k && k.textContent.indexOf("周期#") === 0; })[0];
    res.header_period_no = !!pStat && pStat.querySelector(".k").textContent === "周期#1";
    res.header_period_date = !!pStat && /^\\d{4}-\\d{2}-\\d{2} ~ \\d{4}-\\d{2}-\\d{2}$/.test(pStat.querySelector(".v").textContent);
    /* 「手动输日期」弹窗: 点工具栏入口 → 输入周期编号 → 提示区显示对应日期 → 提交回灌 @周期#N */
    var manualBtn = document.querySelector('[data-range="manual"][data-range-target="list"]');
    if(manualBtn) manualBtn.click();
    res.date_modal_open = document.getElementById("dateWrap").classList.contains("open");
    var perInp = document.getElementById("d_period");
    if(perInp){ perInp.value = "1"; perInp.dispatchEvent(new Event("input", {bubbles:true})); }
    res.period_hint = /周期#1 对应日期: \\d{4}-\\d{2}-\\d{2} ~ \\d{4}-\\d{2}-\\d{2}.*当前周期/.test(document.getElementById("d_hint").textContent);
    res.period_preview = /将执行:\\s+list @周期#1/.test(document.getElementById("d_preview").textContent);
    if(perInp) perInp.dispatchEvent(new Event("blur", {bubbles:true}));
    res.period_norm = !!perInp && perInp.value === "#1";
    if(perInp){ perInp.value = "1"; perInp.dispatchEvent(new Event("input", {bubbles:true})); }
    document.getElementById("d_ok").click();
    res.period_cmd = /list @周期#1/.test(txt()) && /周期#1 \\d{4}-\\d{2}-\\d{2} ~ \\d{4}-\\d{2}-\\d{2}/.test(txt());
    var de = document.documentElement;
    res.inner_w = window.innerWidth;
    res.client_w = de.clientWidth;
    res.scroll_w = de.scrollWidth;
    res.overflow_x = de.scrollWidth > de.clientWidth;
  }catch(e){ res.err = String((e && e.message) || e); }
  var d = document.createElement("div"); d.id = "PROBE";
  d.textContent = "PROBE::" + JSON.stringify(res) + "::END";
  document.body.appendChild(d);
});
</script>`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bt-smoke-"));
const pagePath = path.join(tmp, "probe.html");
fs.writeFileSync(pagePath, html.replace("</body>", probe + "\n</body>"), "utf8");
const url = "file:///" + pagePath.replace(/\\/g, "/");

function dumpDom(width){
  const profile = path.join(tmp, "profile-" + width);
  const args = ["--headless=new", "--disable-gpu", "--no-first-run", "--disable-extensions",
                "--user-data-dir=" + profile, "--window-size=" + width + ",900", "--dump-dom", url];
  const r = spawnSync(browser, args, { encoding:"utf8", maxBuffer: 64 * 1024 * 1024, timeout: 90000 });
  const out = r.stdout || "";
  const end = out.lastIndexOf("::END");
  const start = end >= 0 ? out.lastIndexOf("PROBE::", end) : -1;
  if(start < 0) return { parseErr: true, stderr: (r.stderr || "").slice(-300) };
  const raw = out.slice(start + "PROBE::".length, end);
  try{ return JSON.parse(raw); }catch(e){ return { parseErr: true, raw: raw.slice(0, 200) }; }
}

let pass = 0; const fails = [];
const ok = (name, cond, detail)=>{ if(cond) pass++; else fails.push(name + (detail !== undefined ? "  >> " + detail : "")); };

for(const width of [1400, 520]){
  const p = dumpDom(width);
  const tag = "W" + width;
  if(p.parseErr){ ok(tag + " 探针可读", false, JSON.stringify(p)); continue; }
  ok(tag + " 页面无脚本异常", !p.err, p.err);
  ok(tag + " add 拒绝 0.001(不落 ¥0.00 空记录)", p.reject_cent === true, JSON.stringify(p));
  ok(tag + " add 接受千分位 1,200", p.accept_comma === true, JSON.stringify(p));
  ok(tag + " update 拒绝 0.001", p.update_cent_rejected === true, JSON.stringify(p));
  ok(tag + " update 接受千分位 1,500", p.update_comma === true, JSON.stringify(p));
  ok(tag + " 补记记录 list 行显示「创建:」", p.list_created === true, JSON.stringify(p));
  ok(tag + " 换主题后 data-theme=ubuntu", p.theme === "ubuntu", p.theme);
  ok(tag + " 点「记一笔」打开弹窗", p.modal_open === true, JSON.stringify(p));
  ok(tag + " 聚焦类别输入框弹出候选菜单", p.pop_open === true, JSON.stringify(p));
  ok(tag + " 候选条目齐全且文字=类别名", p.cat_opts > 0 && p.cat_text_ok === true, JSON.stringify(p));
  ok(tag + " 浮层容器不拦 mousedown(滚动条可拖)", p.pop_mousedown_ok === true, JSON.stringify(p));
  ok(tag + " 候选条目拦 mousedown(不抢焦点)", p.opt_mousedown_ok === true, JSON.stringify(p));
  ok(tag + " 浮层可滚动且自身滚动不关闭", p.pop_scrollable === true && p.pop_scroll_keeps_open === true, JSON.stringify(p));
  ok(tag + " ↓+Enter 选中候选回填且未提交表单", p.kb_picked === true && p.kb_closed === true && p.modal_still_open === true, JSON.stringify(p));
  ok(tag + " 鼠标点候选回填并收起", p.click_picked === true && p.click_closed === true, JSON.stringify(p));
  ok(tag + " 顶栏周期列显示 周期#1(新账本) 且值仍是起止日期", p.header_period_no === true && p.header_period_date === true, JSON.stringify(p));
  ok(tag + " 点「手动输日期…」打开弹窗", p.date_modal_open === true, JSON.stringify(p));
  ok(tag + " 输入周期编号 → 提示区显示对应日期与当前周期", p.period_hint === true, JSON.stringify(p));
  ok(tag + " 周期预览 list @周期#1; 失焦归一为 #1", p.period_preview === true && p.period_norm === true, JSON.stringify(p));
  ok(tag + " 提交回灌 list @周期#1 并按该周期筛选", p.period_cmd === true, JSON.stringify(p));
  /* 无头窗口的 innerWidth 会比 --window-size 略小(边框/DPI), 只要求生效且不离谱 */
  ok(tag + " 窗口宽度生效(" + width + ")", (p.inner_w || 0) <= width && (p.inner_w || 0) >= width - 40, String(p.inner_w));
  ok(tag + " 无横向溢出", p.overflow_x === false, p.client_w + "/" + p.scroll_w);
}

try{ fs.rmSync(tmp, { recursive:true, force:true }); }catch(e){ /* E3 预期失败: 临时目录清理失败不影响结论 */ }
console.log("PASS " + pass + " / FAIL " + fails.length + "  (browser-smoke: " + path.basename(browser) + ")");
for(const f of fails) console.log("  ✗ " + f);
process.exit(fails.length ? 1 : 0);
