// 生成 v0.2.0「终端配色 + 趋势线」的浏览器探针页: 真实 DOM / 真实按键 / 真实 CSS 变量,
// 由 Edge --dump-dom 读结果(不靠肉眼)。
//   用法: node tests/gen-theme.mjs [输出路径]
// 冻结时钟(与 tests/app.mjs 的 loadApp({now}) 同理), 否则"换一天跑结果就变"(F4)。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { HTML_PATH } from "./env.mjs";

const OUT = process.argv[2] || path.join(os.tmpdir(), "bt-theme-probe.html");
const FROZEN = "2027-08-30";
const [FY, FM, FD] = FROZEN.split("-").map(Number);
let html = fs.readFileSync(HTML_PATH, "utf8");

/* 1) 冻结时钟(必须插在应用脚本之前) */
const clock = `<script>
(function(){
  var Real = Date, ms = new Real(${FY}, ${FM - 1}, ${FD}, 12, 0, 0).getTime();
  function Fake(){
    if(arguments.length === 0) return new Real(ms);
    return new (Function.prototype.bind.apply(Real, [null].concat([].slice.call(arguments))));
  }
  Fake.prototype = Real.prototype;
  Fake.now = function(){ return ms; };
  Fake.parse = Real.parse; Fake.UTC = Real.UTC;
  window.Date = Fake;
})();
</script>
`;
html = html.replace(/<script>/, clock + "<script>");

/* 2) 探针注入在应用脚本内部(才能访问闭包里的 COLOR / appliedTheme / state) */
const probeInside = `
window.__TH = function(){
  const de = document.documentElement;
  const cs = getComputedStyle(de);
  const sp = document.querySelector("#term .l span");
  const node = (sel)=> document.querySelectorAll(sel).length;
  return {
    themeAttr: de.getAttribute("data-theme"),
    setting: state.settings.theme,
    applied: appliedTheme,
    js_green: COLOR.green,
    css_green: String(cs.getPropertyValue("--green")||"").trim(),
    body_bg: getComputedStyle(document.body).backgroundColor,
    first_span_color: sp ? sp.style.color : "",
    trend_svg: node(".chart-bars svg.trend"),
    trend_polyline: node(".chart-bars svg.trend polyline"),
    trend_circle: node(".chart-bars svg.trend circle"),
    trend_frame: node(".chart-bars[data-chart='trend']"),
    bars_cols: node(".chart-bars[data-chart='bars'] .chart-col"),
    inner_w: window.innerWidth,
    overflow_x: de.scrollWidth > de.clientWidth
  };
};`;
html = html.replace(/<\/script>/, probeInside + "\n</script>");

/* 3) 外部脚本: 真实按键跑命令, 逐步取探针 */
const probeOutside = `
<script>
window.addEventListener("load",()=>{
  const inp = document.getElementById("cmdline");
  const run = (c)=>{ inp.value = c; inp.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true})); };
  const out = {};
  run("add 100 餐饮 午餐");
  run("add 60 交通 地铁 @2027-08-28");
  run("add 240 购物 外套 @2027-08-29");

  run("chart week bar");            out.default_chart = window.__TH();   // 默认: 不应有趋势线
  run("chart week bar +trend");     out.overlay       = window.__TH();   // 叠加
  run("chart week trend");          out.standalone    = window.__TH();   // 独立趋势图
  run("set theme powershell");      out.ps            = window.__TH();   // 换配色(已输出内容应一起重绘)
  run("set theme cmd");             out.cmd           = window.__TH();
  run("undo");                      out.undo          = window.__TH();   // 撤销回到上一套
  run("set theme default");         out.back          = window.__TH();

  const d = document.createElement("div"); d.id = "PROBE";
  d.textContent = "PROBE::" + JSON.stringify(out) + "::END";
  document.body.appendChild(d);
});
</script>
</body>`;
html = html.replace(/<\/body>/, probeOutside);
fs.writeFileSync(OUT, html, "utf8");
console.log("written", OUT, html.length);
