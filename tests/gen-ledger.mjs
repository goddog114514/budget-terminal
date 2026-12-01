// v0.1.3 仅记账模式端到端生成器: 注入"未设预算"账本 → 真实跑命令 → 供无头 Edge 截图。
//   用法: node tests/gen-ledger.mjs [输出.html] [页面]
//         page = home(默认) | settings | wallet | boot
//         boot = 账本预置成"未设预算", 看重启后的首屏(banner + budget 首屏输出)
// 产物默认写到系统临时目录, 不污染仓库(与 gen-clean / gen-chart 同一约定)。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { HTML_PATH } from "./env.mjs";

const html = fs.readFileSync(HTML_PATH, "utf8");
const page = (process.argv[3] || "home").toLowerCase();
const outPath = process.argv[2] || path.join(os.tmpdir(), "bt-ledger-" + page + ".html");

/* 数据用真实命令造(budget off → 记账 → amort), 保证与用户路径完全一致:
   不手写 records, 就不会出现"截图好看但落账口径不对"的假证据。
   page=boot 用预置账本, 不再跑命令(否则看到的是"预算模式首屏 + 切换回执")。 */
const afterBoot = page === "settings" ? 'showPage("settings");'
                : page === "wallet"   ? 'showPage("wallet");'
                : page === "boot"     ? ''
                : 'runCommand("budget");';
const clearFirst = page === "boot" ? "" : 'runCommand("cls");';
const seedCmds = page === "boot" ? "" : `
      runCommand("wallet add 微信 3000 启动资金");
      runCommand("budget off");
      runCommand("add 38 餐饮 午餐 $微信");
      runCommand("add 268 购物 降噪耳机 $微信");
      runCommand("amort 1200 30 房租 月租 $微信");
      runCommand("add 15 交通 地铁");`;

const tail = `<script>
window.addEventListener("load", function(){
  setTimeout(function(){
    try{${seedCmds}
      ${clearFirst}
      ${afterBoot}
    }catch(e){
      var d=document.createElement("div"); d.id="GEN_ERR"; d.textContent="GEN_ERR "+(e&&e.message);
      document.body.appendChild(d);
    }
  }, 0);
});
</script>`;

let out = html;
if(!out.includes("</body>")) throw new Error("index.html 缺少 </body>");

/* page=boot 要验证"重启后仍是仅记账"：在 app 脚本之前把账本写进 localStorage,
   让 boot 的首屏(banner + showBudget)本身就处在仅记账模式 —— 只靠事后跑 budget off
   看到的是"预算模式首屏 + 切换回执", 不是重启后的真实样子。 */
if(page === "boot"){
  const seed = `<script>(function(){
  function ymd(dt){ return dt.getFullYear()+"-"+String(dt.getMonth()+1).padStart(2,"0")+"-"+String(dt.getDate()).padStart(2,"0"); }
  var t = ymd(new Date());
  localStorage.setItem("budget_term_v1", JSON.stringify({
    settings:{ budget:0, geoMode:"manual", walletDefault:1 },
    seq:3,
    records:[
      { id:1, amount:38,  category:"餐饮", note:"午餐", place:"", date:t, wallet:1, amortDays:1, amortTotal:38,  mm:0, idx:0, moneyInv:0, indexInv:0, created:t },
      { id:2, amount:268, category:"购物", note:"降噪耳机", place:"", date:t, wallet:1, amortDays:1, amortTotal:268, mm:0, idx:0, moneyInv:0, indexInv:0, created:t },
      { id:3, amount:15,  category:"交通", note:"地铁", place:"", date:t, wallet:1, amortDays:1, amortTotal:15,  mm:0, idx:0, moneyInv:0, indexInv:0, created:t }
    ],
    wallets:[{ id:1, name:"微信" }],
    wops:[{ wallet:1, amount:3000, date:t, note:"启动资金", created:t }]
  }));
})();</script>`;
  out = out.replace("<head>", "<head>\n" + seed);
}

out = out.replace("</body>", tail + "\n</body>");
fs.writeFileSync(outPath, out);
console.log(outPath);
