// 真实浏览器冒烟(可重跑): 把 index.html 放进无头 Edge/Chrome, 用真实输入事件跑一遍
// 本次改动的用户路径, 再从 --dump-dom 里读回探针结果。
//   - 金额边界: add 0.001 拒绝 / add 1,200 接受 / update 0.001 拒绝 / update 1,500 接受
//   - created 读取点: 补记记录在 list 行里显示「创建:录入日」
//   - 换主题后类别候选: datalist 选项的 value/label/text 一致, 输入框 list 绑定完好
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
    var dl = document.getElementById("catlist");
    var opts = dl ? Array.prototype.slice.call(dl.querySelectorAll("option")) : [];
    var inputs = Array.prototype.slice.call(document.querySelectorAll('input[list="catlist"]'));
    res.theme = document.documentElement.getAttribute("data-theme") || "default";
    res.catlist_opts = opts.length;
    res.catlist_label = opts.length > 0 && opts.every(function(o){ return o.value === o.label && o.textContent === o.label; });
    res.catlist_bound = inputs.length > 0 && inputs.every(function(i){ return i.getAttribute("list") === "catlist"; });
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
  ok(tag + " 换主题后类别候选齐全且 value/label/text 一致", p.catlist_opts > 0 && p.catlist_label === true, JSON.stringify(p));
  ok(tag + " 换主题后输入框 list 绑定完好", p.catlist_bound === true, JSON.stringify(p));
  /* 无头窗口的 innerWidth 会比 --window-size 略小(边框/DPI), 只要求生效且不离谱 */
  ok(tag + " 窗口宽度生效(" + width + ")", (p.inner_w || 0) <= width && (p.inner_w || 0) >= width - 40, String(p.inner_w));
  ok(tag + " 无横向溢出", p.overflow_x === false, p.client_w + "/" + p.scroll_w);
}

try{ fs.rmSync(tmp, { recursive:true, force:true }); }catch(e){ /* E3 预期失败: 临时目录清理失败不影响结论 */ }
console.log("PASS " + pass + " / FAIL " + fails.length + "  (browser-smoke: " + path.basename(browser) + ")");
for(const f of fails) console.log("  ✗ " + f);
process.exit(fails.length ? 1 : 0);
