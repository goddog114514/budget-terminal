# BUDGET::TERM 架构与验证基线 · 完整问题清单

> **本文件的双重角色**：① **架构/验证的唯一权威** —— 工程骨架与索引（§1）、怎么验证（§7）、
> 量化指标（§8）、文档分工（§9）；② **审查问题清单** —— 21 条（§3–§5）与实施顺序（§6）、每版影响（§10）。
> **配套文档**：[`README.md`](README.md)（用户手册 + 逐版更新记录）、`HANDOVER.md`（本地约束文件：
> 不变量 / 改动配方 / AI 规范 / 隐私与流程纪律 —— 它**索引本文件**，不重复本文件的内容，分工见 §9.1）。
> **审查对象**：`index.html`（v0.0.5 时点 2609 行 → v0.0.8 已 2944 行 → **v0.0.9 已 3007 行**，单文件应用）+ `README.md` + `.gitignore`
> **审查方式**：静态走查 → 350+ 条无头断言复现 → 真实浏览器（无头 Edge）渲染/交互验证
> **本文件位置**：项目主文件夹（与 `README.md` 同级）
> **行号说明**：行号为 v0.0.5 时点值，代码改动后会漂移；定位请优先用**符号名**（§1.5 有索引）。
> **版本时点**：`v0.1.3`（新增「不设预算时的仅记账模式」：`budget=0` 即未设预算，`budgetOn()` 单一入口决定走不走预算口径，历史应投与已投不清零；`v0.1.2` 修复「预算可用为负时的钱包对照差值」；HTML 注释只陈述当前规则）。
> §1.5 的行号仍是 v0.0.8 时点，定位以符号名为准。

---

## 0. 状态总览

| 严重度 | 条目 | 已修 | 部分 | 未修 |
| --- | --- | --- | --- | --- |
| 🔴 高（正确性 / 结构性） | 5（H1–H5） | **5** | 0 | 0 |
| 🟡 中（一致性 / 可维护性） | 8（M1–M8） | **8**（M1–M8 全部） | 0 | 0 |
| ⚪ 低（清理类） | 8（L1–L8） | **8** | 0 | 0 |
| **合计** | **21** | **21** | **0** | **0** |

**一句话结论**：这不是"架构混乱"的项目，而是"**约定正确、执行时被横向重复侵蚀**"的项目 ——
21 条里有 6 条同源于**缺少三层抽象**：颜色令牌（H1）、表格渲染器（H2）、命令登记表（M1/M2）、状态提交点（H4）—— 这四类抽象现已全部建成（H4 见 v0.09-rev.2）。
这批抽象建好之后，剩下的条目多数是"把已有重复也挂到同一套抽象上"。

已修条目的版本归属：`v0.2.2`（**L4 + L5 + L7** + M3 记录命令补齐）、`v0.2.1`（**M4 + M6 + M8**）、`v0.2.0`（**M3 + M5 + M7**）、`v0.0.12`（H3）、`v0.0.9`（**H4 + H5**）、`v0.0.5`（P1 重构 / M1 / M2 / L1 / L2 / L6 / L8）、`v0.0.4`（L5 初版）。
v0.0.6 的新增代码（分摊成本）**没有引入新的重复**，反而新加了两个单一数据源；
**v0.0.7 修掉了它遗留的窗口口径缺陷**（同一笔钱在五处统计里各算一份/漏算），
并把五处收口成 `collectWindow()` 一套（见 §10.1）。

---

## 1. 工程骨架与索引（作为"一致性"的基准）

> 这一节是**唯一**的实现索引：代码分区、数据流、存储、命令表、符号表、术语表都在这里。
> `HANDOVER.md` 只索引本节，不再重复维护同一份内容（宪法见 §8）。

### 1.1 代码分区

```
index.html (7070 行, 单文件, 无构建, 无依赖)
├─ <style>  ~840 行  :root 令牌 → 组件规则 → 弹窗规则 → 终端/表格规则 → 选项卡规则
│                     → 图表规则(.chart-bars/.chart-pie/.chart-legend) → 三页外壳/钱包页/设置页/终端回显(v0.1.0)
├─ <body>   ~230 行  nav.pages(● 主页 / 钱包 / 设置, v0.1.0) · header#statusbar · nav.toolbar
│                     (命令按钮 + 3 个下拉; v0.1.0 移除「配置 ▾」「地点 ▾」) · #investbar · main#term · footer#pageFooter
│                     main#pageWallet(钱包页, 内容由 renderWalletPage 现算)
│                     main#pageSettings(设置页, 卡片由 SETTING_CARDS 生成并挂载弹窗面板)
│                     · 7 个弹窗(XWrap > XModal; 记一笔弹窗内含 3 个选项卡面板)
└─ <script> ~6000 行 按分区注释组织：
    常量(含 AMORT_* / WALLET_* / CHART_* / COLOR / CAT_PALETTE / COMMANDS) → 比率助手 → 状态与持久化(含 normalizeWallets/ensureWallets) → undo/redo →
    FSA 自动写盘 → 日期工具 → 周期引擎 → 投资换算(含 recDays/recTotal/recWindow) →
    ★窗口统计唯一入口(collectWindow/sumRange/recAmountInRange) → 预算派生 →
    渲染助手(kvRow / 图形块) → 输入/分发(COMMANDS→dispatch, 含 $钱包 参数) → 各命令(含 doAmort/doWallet) →
    ★钱包口径唯一入口(walletRows/walletBalance/walletLedger) →
    ★窗口解析唯一入口(resolveWindow) → 总结/图表/合并入口/导出 →
    配置/燃尽/资产 → UI 装配(弹窗/选项卡/工具栏/下拉/补全) →
    ★三页外壳(showPage/afterPageCommand/SETTING_CARDS/renderWalletPage) → boot
```

### 1.2 数据流（每个命令都走这条线）

```
UI(按钮/弹窗/下拉) ──拼命令字符串──▶ runCommand(raw)
                                      │
                                      ├─ 解析 & 回显 & 入历史
                                      ├─ canonicalCmd(cmd) 解析别名
                                      ├─ undo/redo → 直接 dispatch（不进撤销栈）
                                      └─ 其余 → mutate(() => dispatch(cmd, tokens))
                                                   │
                                              doXxx(tokens)
                                                   ├─ 校验参数
                                                   ├─ 改 state
                                                   ├─ save()   → localStorage + FSA 写盘
                                                   └─ 渲染     → line/kvRow/refreshHeader/renderInvestBar
```

**"UI 拼串回灌 `runCommand`"是本项目最值得保留的决策**：下拉、弹窗（含「记一笔」两个选项卡）、
工具栏命令全部拼命令字符串回灌，因此双通道行为、撤销栈、日志格式天然一致（见 §2 亮点 1）。

### 1.3 存储与仓库形态

```
localStorage[budget_term_v1]  ⇄  budget_term_backup.json（FSA，带 {app,version,savedAt} 头；v0.1.0 起另含 wallets/wops 增量字段）
目录句柄 → IndexedDB(budget_term_fs / kv)
仓库：index.html · README.md · ARCHITECTURE-REVIEW.md · LICENSE · NOTICE · .gitignore
      · release-notes/ · tests/          （HANDOVER.md 有意不入库，见 §8）
```

**设计基准（判断"统一"的标尺）**：单文件、零依赖、命令行 + 按钮双通道、单一可变 `state` + 纯派生计算、
所有用户数据走 `textContent`（无注入）、中文注释 + 英文标识符。

### 1.4 命令表（50 个名字 = 24 主名 + 26 别名；设置入口在 config 下）

由代码里的 `COMMANDS` 登记表派生 —— 改命令请改登记表，别在别处抄（M1）。

```
help(?) (h)      查看帮助                     set            周期/投资/阈值等设置(见下)
budget           当期预算进度                  forecast(burn)(predict)  燃尽预测
budget log [N|all]  逐期发放/消费/占用/结转明细(v0.2.0)
add(a)           记一笔                        amort(amortize) 分摊成本(总价/天数/类别)
recur(repeat)    经常性支出(持续/频率/分摊)    config set period|periodstart|periodend  周期设置
wallet(acct)     钱包(付款账户)                config set monthstart <1-28>  按月模式每期起始日
list(ls)         消费列表(类别/@日期/@period)   search(find)   查找(类别/#编号/金额/@日期)
del(rm)(delete)  删除(支持 3 5-8 多选)         update(edit)   修改/改地点(#-)
update cat <旧> <新>  批量改类别(v0.2.0)        import        批量粘贴导入(CSV/TSV, v0.2.0)
pay(invest)      标记已投                      place(where)   手动设置/清除地点
config set geo auto|manual  地点模式          config set geokey <Key>  腾讯地图 Key
config set invest <比例%>  配置投资比例       config set budget <金额> [now]  配置预算(now=仅当期)
config set period <N天>    配置周期(滚动)     config set period natural  回到按月周期
config set period <起> <止>  配置周期(起止日,  天数自动算)
config set periodstart <日期>  周期起点(锚点)  config set periodend <日期>  本期截止日(天数自动算)
summary(sum)     总结(day/week/month/cat/类别)  chart(charts)(viz)  图表总结(柱状图/饼图 + 分析)
report(overview) 总结与图表(合并入口)          export         导出 md|txt|csv(明细)
assets(asset)(networth)  资产看板              undo(u)        撤销
redo             重做                          config(settings)(thresholds)(alerts)  查看配置
cls(clear)       清屏
wallet 子命令: add | in | out | tr | mv | use | name | del | log          # 钱包(含 v0.1.1 转账)
add/amort/recur/update 的付款钱包参数: $钱包(位置无关, 如 add 50 餐饮 $微信; 名字带空格写 $"…")
set 子命令: daily | monthstart | weekstart | alert | rate | category
注: 旧写法 set budget / set invest(consume/ratio) / set period(periodstart|periodend) 仍兼容,
    但 help 只推荐 config set … (v0.0.15: 周期设置搬进 config;
    （v0.1.0: 界面全部收进「设置」页 —— 主页工具栏的「配置 ▾」已移除, 月起始日也收进 config）)
```

### 1.5 关键符号索引（v0.0.8 行号，仅作起点，定位以符号名为准）

| 符号 | 行 | 职责 |
| --- | --- | --- |
| `LS_KEY` / `APP_VERSION` | 388 / 389 | 存储 key（**不得改**）与应用版本号 |
| `AMORT_MIN_DAYS` / `AMORT_MAX_DAYS` / `AMORT_DAYS_UNIT` | 403 | 分摊天数区间 2~3650 与"月→天"折算 30 |
| `:root` | 24 | **颜色/面板令牌单一数据源（19 个）** |
| `COLOR` / `CAT_PALETTE` / `PREDEFINED` | 421 / 444 / 446 | 颜色表、类别调色板、已知类别 |
| `defaultSettings` / `normalizeSettings` / `normalizeRecords` | 473 / 495 / 535 | 默认值、加载与导入共用的归一化（分摊字段在 `normalizeRecords`） |
| `loadState` / `save` / `mutate` / `applyState` / `undo` / `redo` | 479 / 571 / 588 / 599 / 603 / 612 | 加载、落盘、撤销快照、恢复、撤销/重做 |
| `restoreFromText` / `doBackupDownload` | 641 / 663 | 备份导入 / 导出下载 |
| `investOf` / `recomputeAllInvest` / `recDays` / `recTotal` / `recAmortized` | 912 / 918 / 902 / 903 / 908 | 投资换算（按**总价**）、比例变更重算、分摊记录读取入口 |
| `recWindow` / `recDaysInRange` / `recInWindow` / `recAmountInRange` / `recAmountUpToToday` / `sumRange` / `collectWindow` / `investTotalsOf` | 912 / 917 / 924 / 926 / 933 / 937 / 993 / 1008 | **窗口统计唯一入口**（v0.0.7）：分摊按"落在统计窗口内的天数"计；`collectWindow` 是总结/报告/`periodSnapshot` 共用的窗口统计，`investTotalsOf` 是应投/已投合计 |
| `periodBounds` / `currentPeriod` / `ensureEpoch` | 840 / 871 / 1002 | 周期引擎与账本起点对齐 |
| `monthPeriodBounds` / `periodSetDays` / `periodSetStart` / `periodSetEnd` / `periodSetRange` / `periodErrText` | ~1150 / ~2290 | **周期设置唯一入口（v0.0.15）**：命令 `config set period|periodstart|periodend`、设置页「周期持续时间」卡与 `periodModal` 面板共用；天数(`lengthDays`)一律由起止日期推导，失败原因统一出文案 |
| `investAmount` / `investFull` | 951 / 987 | 池分摊、全额投资 |
| `moneyPending` / `indexPending` / `totalCharge` / `grantedTotal` / `availableBalance` / `periodSnapshot` | 934 / 935 / 1104 / 1033 / 1041 / 1110 | 池累计、占用合计（**只累计到今天**）、发放/结转/当期口径（复用 `collectWindow`） |
| `catPool` / `catAllocated` / `catPoolLeft` / `catBudgetRows` / `catAlertList` / `set category` | ~1550 附近 | **类别余额（信封）唯一口径来源（v0.0.14）**：总可用余额 = 当期预算 × N%、可配置余额 = 总可用 − 已配置、每类使用率（`collectWindow` 单类别）、预警阈值（与今日/周期预算同一份 `thresholds`）。顶栏、`budget`、`config`、弹窗全部复用，不再各写一遍求和 |
| `kvColWidth` / `kvRow` | 1092 / 1102 | **统一表格渲染器（含窗口自适应列宽）** |
| `normalizeWallets` / `cleanWalletName` / `ensureWallets` | ~1030 附近 | **钱包归一化与不变量修复（v0.1.0）**：加载与导入共用；重名/空名/超长名丢弃，至少一个钱包、默认 id 与记录引用自愈 |
| `walletRows` / `walletBalance` / `walletLedger` / `walletBudgetCompare` | ~2900 附近 | **钱包口径唯一入口（v0.1.0）**：余额=存入−取出−已付支出(总价, 截至今天)、本期支出=消费口径(collectWindow)、流水(存入/取出/支出)、与预算对照；命令与钱包页共用 |
| `doWallet` / `walletAdd` / `walletInOut` / `walletMv` / `walletUse` / `walletRename` / `walletDel` | ~3000 附近 | 钱包命令族（v0.1.0）：add/in/out/mv/use/name/del/log，全部在落账前校验（钱包不存在则整条中止） |
| `showPage` / `afterPageCommand` / `renderWalletPage` / `SETTING_CARDS` / `mountSettingsCards` | ~6500 附近 | **三页外壳（v0.1.0）**：页面切换(.page-hide)、非主页命令输出回显与设置页回填、钱包页渲染、设置页"卡片挂载既有弹窗面板"的唯一清单 |
| `findMarkedToken` / `quoteWallet` / `modalWalletPart` | ~2350 附近 | **`$钱包` 参数（v0.1.0）**：与 `#地点` 共用一份"带前缀标记"解析；弹窗下拉只在非默认钱包时才拼 `$"…"` |
| `COMMANDS` / `CMD_ALIAS` / `canonicalCmd` | 1177 / 1209 / 1217 | **命令登记表与别名解析** |
| `dateCondOf` / `dateKeywordCond` / `parseSearchQuery` / `searchAmountHit` / `doSearch` / `bindSearch` | 2800 附近 | **查找唯一实现（v0.0.13）**：`@日期`条件由 `list`/`search` 共用；查询解析（关键词/#编号/金额/日期）、金额双口径（等值认两种、比较只按总价）、结果渲染复用 `renderRecordRow`；工具栏搜索框回车回灌 `search …` |
| `resolveWindow` / `noCategoryHint` | 2130 附近 | **窗口解析唯一入口**：`summary` / `chart` / `report` 共用，返回 `{win,name,isDay}`；`kind="date"` 支持指定某一天 |
| `parseChartArgs` / `chartBuckets` / `renderBarChart` / `renderPieChart` | 2190 附近 | 图表参数 / 分桶(每桶走 `collectWindow`) / 柱状图 DOM / 饼图 DOM（v0.0.10） |
| `printChartTable` / `printChartAnalysis` / `renderChartBody` / `doChart` / `doReport` | 2380 附近 | 文本数据表 / 自动分析 / **绘图唯一实现(`chart` 与 `report` 共用)** / 两个命令入口（v0.0.10） |
| `toggleDd` / `closeDd` / `onRangeMenuItem` / `RANGE_COMMANDS` | 2990 附近 | **范围下拉唯一实现**：消费列表与合并后的总结共用（v0.0.10 同版迭代） |
| `dateModalTarget` / `dateModalCmd` / `openDateModal` / `applyDateModal` | 3050 附近 | 同一个手动输日期弹窗按 target 拼 `list` / `report` 命令（v0.0.10 同版迭代） |
| `printHelp` / `runCommand` / `dispatch` | 1220 / 1286 / 1305 | help 渲染 / 命令入口 / 分派 |
| `doXxx`（17 个命令处理器） | 1331（`doSet`）– 2176（`doAssets`） | 各命令实现 |
| `makeRecord` / `amortSplitLine` / `parseDaysToken` / `doAmort` | 1565 / 1577 / 1588 / 1602 | 记录工厂、分摊明细行、天数解析、`amort` 命令 |
| `recurPlan` / `recurDates` / `recurStep` / `recurEndDate` / `addMonthsClamped` / `doRecur` | ~3450 附近 | **经常性支出的唯一计算入口（v0.0.15）**：持续(日/周/周期/月) × 频率(日/周/周期/月) 推扣款日；不分摊 = 生成 N 笔独立记录，分摊 = 1 笔分摊成本；弹窗预览与提交共用 `recurPlan()` |
| `renderRecordRow` / `refreshHeader` / `renderInvestBar` | 1654 / 2220 / 2264 | 列表行 / 顶栏 / 理财条 |
| `buildReportText` / `showSettings` | 2008 / 2081 | 导出报告 / `config` 输出 |
| `doForecast` / `forecastData` / `doAssets` | 2139 / 2106 / 2176 | 燃尽预测 / 预测数据 / 资产看板 |
| `setModalTab` / `updateAmortHint` / `amortPickDate` / `openAdd` / `submitModal` / `submitAmort` | 2383 / 2400 / 2437 / 2465 / 2536 / 2530 | **「记一笔」双选项卡**、实时预览、**起始日期唯一解析入口**、提交 |
| 补全区：`CMD_WORDS` / `argCandidates` / `completionCandidates` / `textWidthPx` | 2624 / 2636 / 2705 / 2733 | **补全词 / 语义槽位 / 补全入口 / 字宽度量** |
| `boot` | 2813 | 启动（loadState → 渲染 → 绑定 → banner） |

### 1.6 术语表

| 术语 | 含义 |
| --- | --- |
| 占用 / 总花费 | `消费 ÷ N`（预算口径的"真实消耗"） |
| 应投 | `占用 × (1−N)`，拆成"应投货币 / 应投指数"两池 |
| 池 / 未投池 | 各记录 `应投 − 已投` 的累计（跨期累计） |
| 全额投资 | 池 ≥ 阈值（货币 100 / 指数 20）时一次性投掉整池，按未投额比例分摊 |
| 结转 / 透支 | 当期占用 < 发放 → 剩余结转到下期；> 发放 → 从下期发放扣回 |
| 周期 | `month`（自然月或自定义起始日）或 `rolling`（固定 N 天） |
| epoch | 账本起点（第一期发放所在周期起点），必须落在真实周期边界 |
| 当期覆盖 | `periodBudget[start]` 只改某一期的预算 |
| 批次 | 每次「全额投资」分摊时处理的池子；支持一笔只投一部分 |
| **分摊成本** | 一次性付掉的总价按天数摊到每天：`amount`=每天金额，`amortDays`=天数，`amortTotal`=总价；**投资按总价记一次**（v0.0.6） |
| 口径 | 同一个数字的两种读法：**消费口径=每天**、**投资口径=总价**（v0.0.6 起的分摊成本要严格区分，§10 的 F13） |
| 钱包 | 付款账户（现金/微信/…），**余额手动维护**；对钱包的扣款永远按**总价**且只算截至今天 —— 与预算的发放/占用/结转互不参与（v0.1.0） |
| 页面 | 主页（原终端）/ 钱包 / 设置三个顶层视图，同一时间只显示一个（v0.1.0） |

---

## 2. 亮点（审查中确认健康、应保持的约定）

1. **"UI → 命令字符串 → `runCommand`" 漏斗**：下拉菜单、3 个弹窗、工具栏真实命令全部拼串回灌
   `runCommand`，因此双通道行为、撤销栈、日志格式天然一致 —— 这是本项目最值得保留的决策。
2. **`mutate()` 快照-比对-入栈**统一了 undo/redo，且读命令不污染撤销栈。
3. **单一 `state` + 纯派生**：`consumeShare/rateSplit/periodSnapshot/forecastData/grantedTotal`
   全部现算，无影子副本、无缓存失效问题。
4. **渲染安全一致**：`line/addSeg/mkSpan/dotPair` 一律 `textContent`，`innerHTML` 仅用于清空（4 处）。
5. **文档纪律**：README 需求对照表 + 逐版本更新记录（现象/原因/解决），`.gitignore` 分区注释屏蔽个人数据。

---

## 3. 🔴 高优先级

### H1 · 主题双轨：CSS 令牌 vs JS 内联颜色字面量 —— ✅ 已修（v0.0.5 · P1）

| 项 | 内容 |
| --- | --- |
| 问题 | CSS 定义 12 个颜色令牌且 100+ 处 `var(--x)`，但 JS 侧另有 **224 处** `"#3dff7a"` 之类字面量，同一语义色在两层各写一遍 |
| 证据 | `:root`（L24）vs 遍布全文件的 `c:"#..."`；`LEVEL_COLOR`、`PREDEFINED` 调色板、`ratioDot`、`recStatus` |
| 影响 | 换配色 = 全文件替换，必然漏改；v0.0.3 那个"弹窗按钮黑字看不见"正是漏改产物 |
| 修复 | 新增 `COLOR` 常量表（L375）：**启动时读 `:root` 的 CSS 变量**，读不到回落内置字面量；补齐令牌 `--index/--pure/--faint/--cat-fallback/--panel-2/--panel-3/--field`；**307 处**引用改为 `COLOR.*` |
| 现状 | JS 里除 `COLOR` 定义块与调色板 2 个扩展色外**无颜色字面量**（`COLOR.*` 299 处）；改配色只需改 `:root` 一处 |
| 相关 | `COLOR`、`CAT_PALETTE`、`PREDEFINED`（L398-400） |

### H2 · 表格渲染 4 套实现（列宽还不一致）—— ✅ 已修（v0.0.5 · P1）

| 项 | 内容 |
| --- | --- |
| 问题 | 同一件事 4 套写法：`printSummaryReport` 的 `rows` 数组 + `padEnd(24)`；`doForecast`/`doAssets` **各一份逐字节相同**的 `row()` 闭包 + `padEnd(22)`；`showSettings` 手写空格对齐；另有 3 个从未被调用的表格助手 |
| 证据 | `printSummaryReport`(L1725)、`doForecast`/`doAssets` 的 `const row=…`、`showSettings`(L1926)；死函数 `boxLines`/`hr`/`tableRow` |
| 影响 | 命令之间数值列对不齐；新增表格必然再抄一遍 |
| 修复 | 统一 `kvRow(key, value, width, color, glow)`（L1035），4 条路径全部改走它；列宽不再写死，改为**按终端宽度自适应**（`kvColWidth()`/`termCols()`，≈列数×26%，夹在 14~24，`resize` 失效重算） |
| 现状 | summary/forecast/assets/config **列宽完全一致**；560px 窄窗列宽自动收到 16，1400px 用满 24 |

### H3 · "分类(category)"有 3 个真相来源 —— ✅ 已修（v0.0.12 · P1）

| 项 | 内容 |
| --- | --- |
| 问题 | ① 弹窗 datalist 用 `PREDEFINED.keys()`；② `doList` 的"现有类别"提示用记录里的 `category`；③ Tab 补全用 `allCategories()` 并集。三者不同步；自定义类别注册时颜色恒为 `#8be9fd`，与 `catColor()` 的**兜底色完全相同** → 颜色机制形同虚设；导入备份后不刷新 datalist |
| 证据 | `validateCategory`(L1455) 写入 `PREDEFINED.set(c,"#8be9fd")`；`catColor` 兜底同为 `#8be9fd`；`refreshCatlist`(L2158) 只遍历 `PREDEFINED.keys()`；`allCategories`(L2397) 是并集；`restoreFromText`(L586) 只调 `refreshHeader` |
| 影响 | 用户自定义类别在**刷新页面后不再出现在表单下拉里**（Tab 补全却仍能补出来）；类别配色无意义 |
| 建议 | 收敛成 `knownCategories()` 单一入口（`PREDEFINED ∪ 记录`），弹窗/补全/提示共用；类别底色改为按名称哈希取 `CAT_PALETTE`；`restoreFromText` 里补 `refreshCatlist()` |
| ✅ **修复（v0.0.12 P1）** | `knownCategories()` 成为**单一真相来源**：`refreshCatlist()`、三处 `argCandidates()` 类别位、`list`/`summary`/`chart`/`report` 提示与 `customCatColor()` 全部复用；`validateCategory()` 不再写全局 `PREDEFINED`（消除命令失败时的副作用）；新增 `CUSTOM_CAT_PALETTE` 8 色（与默认色板不重叠），按已知自定义类别的**排序索引**分配 → 相邻类别必异色、跨会话稳定（比"按名称哈希"更彻底地解决相邻同色）。`restoreFromText()` 走 `commit() → refreshAll() → refreshCatlist()`，导入备份后不再丢。护栏：`test8` P1.28–P1.33、`test3` C9/C10 系列与 4 组变异 |
| 风险 | 低（纯 UI 数据源收敛，不涉及账本计算） |

### H4 · "改数据 → 落盘 → 刷新"缺统一提交点 —— ✅ 已修（v0.09-rev.2 · P0）

| 项 | 内容 |
| --- | --- |
| 问题 | 3 种写法并存：① 靠 `runCommand` 的 `mutate` 包一层（多数命令）；② UI 处理函数自己再包 `mutate`（列表行按钮、`doInvestFull`）；③ 领域函数内部直接 `save()`（`investAmount`）。**没有单一 commit 点** |
| 证据 | 修复前 `save()` **25 处**、`refreshHeader()` **23 处**，散落在 20+ 个函数里；`mutate()` 仅 5 处 |
| 影响 | "改了数据但界面没刷新"这类缺陷会持续产生 —— v0.0.4 修的"改设置后顶栏不刷新"就是这个模式的必然产物 |
| 修复 | 新增 `refreshAll()`（`refreshHeader` + `refreshHistoryUI` + `refreshCatlist`）与**唯一提交点** `commit(){ save(); refreshAll(); }`；`runCommand` 出口调用 `commitIfDirty()`（`pendingCommit` 由 `mutate()` 在快照确实变化时置位）；`applyState()` / `restoreFromText()` / 列表行按钮 / `doInvestFull()` 各自在出口调 `commit`。命令函数只改 `state`，不再自己 `save()`/`refreshHeader()` |
| 现状 | `save()` 仅在 `loadState()`（启动落盘，非命令）与 `commit()` 里各调一次；`refreshHeader()` 只在 `refreshAll()` 里调。**命令路径只有一个落盘 + 一个刷新出口** |
| 风险 | 中高（已完成）：碰了几乎所有 `doXxx`；用现有 **455 条断言**全量回归（全绿）+ 3 组变异（见 §7.4）验证 |

### H5 · 双通道覆盖不对称 + 弹窗 edit 分支是死代码 —— ✅ 已修（v0.09-rev.1）

| 项 | 内容 |
| --- | --- |
| 问题 | README 宣称"命令行 + 按钮双通道"，但：**「全额投资」只有鼠标**（无对应命令）；`config` **只有命令行**（无按钮）；`open-add` 弹窗的 edit 分支不可达（`modalMode` 永远 `"add"`、`modalId` 永远 `null`），所以 `update` 也只能走命令行 |
| 证据 | `doInvestFull` 仅被工具栏按钮调用；`modalMode`/`modalId` 只在复位时写；工具栏 17 处 `data-cmd` 无 config |
| 修复 | 三条都补齐（未做"仅 UI"的降级）：① 新增 `pay full [mm\|idx]`（别名 `invest full`），把"执行+播报"抽成 `investFullRun(kind)` 供命令与按钮共用；② 工具栏加 `data-cmd="config"` 按钮，理财条 `全额投资` 改为回灌 `runCommand("pay full …")` —— 与命令行同一条通道、撤销栈单步；③ `list` 行加 `✎ 编辑` → `openEdit()` 进入 `modalMode="edit"`、提交走 `update` 命令，编辑态隐藏选项卡、失效行不可编辑 |
| 现状 | 命令 ↔ 按钮能力对齐；`open-add` 的 edit 分支不再是死代码；`pay full` 有补全、有 help、有 README 行 |
| 相关 | `COMMANDS` / `doPay` / `doPayFull` / `investFullRun` / `doInvestFull` / `invCluster` / `openEdit` / `setModalTab` / `setModalTabsVisible` / `submitModal` / `renderRecordRow`；护栏 `tests/test6.mjs`（43 条）+ 6 组变异 |

---

## 4. 🟡 中优先级

### M1 · 命令清单四处漂移 —— ✅ 已修（v0.0.5）

| 项 | 内容 |
| --- | --- |
| 问题 | `dispatch()` 的 switch（含各别名）、`HELP_LINES`（help 输出）、`CMD_WORDS`（Tab 补全）各抄一份命令表 → `config/settings/thresholds/alerts` **能用但 help 里查不到**；别名只存在于 dispatch；`case "budget show"` 永远匹配不到（命令名只取第一个 token） |
| 证据 | 修复前 `HELP_LINES` 无 config 条目；`CMD_WORDS` 16 个词；`case "budget": case "budget show":` |
| 修复 | 新增**唯一**的命令登记表 `COMMANDS`（L1110，29 行 = 16 命令 + 13 子用法），由它派生三样东西：`printHelp()`（含自动生成的「命令别名」块）、`canonicalCmd()` 别名解析（L1149）、`CMD_WORDS`（L2394）；`dispatch` 改为 `switch(canonicalCmd(cmd))`（L1237）只按主名分派；`argCandidates` 先归一别名 |
| 顺带修复 | 别名 `u` 以前走 `mutate()` 包一层 → 撤销后又被当成"新改动"压栈**并把 redo 清空**；现在 `runCommand` 用主名判断（L1218 区） |
| 现状 | 34 个名字（16 主名 + 18 别名）全部有 help 行、有补全、有 dispatch 分支；`help` 补齐 `config` 且 `redo` 独立成行 |

### M2 · Tab 补全槽位模型不统一 —— ✅ 已修（v0.0.5）

| 项 | 内容 |
| --- | --- |
| 问题 | 用"第几个 token"当槽位，但 `@日期` 是**位置无关**参数（`add @2027-08-18 300 购物` 与 `add 300 购物 @2027-08-18` 都合法）→ ① `add` 忽略槽位，**金额位也提示类别**；② `update` 的类别放在**金额位**（slot 2），真正的类别位（slot 3）返回空 —— `update 1 60 餐` 补不出来、`update 1 餐` 反而提示"餐饮"；③ 多余槽位重复提示 id/类别 |
| 证据 | 修复前 `argCandidates` 里的 `slot===1/2/3` 判定；`if(cmd==="add") return [...PREDEFINED.keys()]`（无槽位判断） |
| 修复 | 改为**语义槽位** `arg` = 已输入的"值参数"个数（命令名与 `@日期` 都不计入），全命令共用；正在输 `@` 时只给有意义候选（仅 `list` 有 `@today/@period/@month`）。见 `argCandidates`(L2406) |
| 实测（真实浏览器 + 真实按键） | `update 1 60 餐`+Tab → `update 1 60 餐饮`；`update 1 餐`+Tab → 不动；`add 50 餐`+Tab → `add 50 餐饮`；`a 50 交`+Tab → `a 50 交通`；`add @2027-08-18 50 餐`+Tab → `…50 餐饮`；`list @t`+Tab → `list @today` |

### M3 · 数字解析 4 套，校验强度不一致 —— ✅ 已修（v0.2.0；v0.2.2 补齐记录类命令）

| 项 | 内容 |
| --- | --- |
| 证据 | `numeric()`（严格正则，16 处）、`parseFloat`（`set alert`、`input2num`）、`input2num`（弹窗，去逗号，5 处）、`Number()`（归一化，4 处） |
| 影响 | 同一输入在不同入口命运不同：`set budget 1e3` 被 `numeric` 拒，弹窗/归一化路径却接受；`set alert 8e2` 被 `parseFloat` 收成 800 再被范围过滤 |
| 修复（v0.2.0） | 新增 `parsePercent()` / `parseIntIn()`，`parseAmount()` 接受千分位；`set alert` / `set rate` / 比例命令 / 全部弹窗金额·天数·比例改用这三个入口，`input2num` 与 `parseFloat` 调用点清零（归一化里的 `Number()` 属"容错读旧数据"，保留） |
| 补齐（v0.2.2） | 记录类命令 `doAdd` / `doUpdate` / `doAmort` / `doRecur` / `walletAdd`（初始金额，0 仍允许）改走 `parseAmount`：`add 0.001` 不再落成 ¥0.00 空记录，千分位命令行同样可填；`updateDailyHint` 改走 `parseAmount`、`updateInvestHint` 改走 `parsePercent` |
| 现状 | 用户输入只有一套口径：`1,200` 在命令（含记录命令）与弹窗都能用，`8e2` / `0.001` 在两处都被拒（test16 AM1–AM17） |
| 风险 | 低（已补 test16 M3.1–M3.13 与 `m_parse_comma`） |

### M4 · 弹窗 ID 命名 3 套，CSS 因之重复 —— ✅ 已修（v0.2.1）

| 项 | 内容 |
| --- | --- |
| 证据 | 记一笔：`f_*` + `btnSubmit/btnCancel` + `mTitle`（4 + 5 处）；预算：`b_*`（9 处）；日期：`d_*`（11 处）。同一"主按钮"角色的颜色规则因此分散在 `#btnSubmit,#b_current` 与 `#b_daily_save,#d_ok` 两条，红色同理 |
| 影响 | 新增弹窗极易漏设颜色 —— v0.0.3 的"黑字看不见"就是在这个结构上发生的 |
| 修复（v0.2.1） | 骨架收成 **`.mwrap` + `.mbox`** 两个类（遮罩 / 面板），9 个 ID 的选择器列表全部删除；控件 ID 统一 `#<名字>Modal` + `#<名字>_<字段>` / `_ok` / `_cancel`（`add_*` / `add_amort_*` / `add_recur_*` / `add_panel_*`）；按钮颜色收敛为 **四个语义类** `.mbtns button.primary/.danger/.accent/.ghost` —— `.accent`（青）是次操作档，例如「设为默认(各期)」，比原建议多这一档是为了不丢青色的层级 |
| 现状 | 新增弹窗只需挂两个类再给按钮挑语义类；CSS 里不再有按 ID 逐条设色的规则；`test16` M4.1–M4.8 逐弹窗核对，`m_m4_skeleton` / `m_m4_btn_class` / `m_m4_id_prefix` 三组变异守着 |
| 风险 | 低（纯 HTML/CSS + `bindModal` 选择器） |

### M5 · 工具栏把"命令"与"伪动作"塞进同一个 `data-cmd` —— ✅ 已修（v0.2.0）

| 项 | 内容 |
| --- | --- |
| 证据 | 17 处 `data-cmd`：`budget/summary day/export md/cls…` 是真命令，`open-add/open-budget/backup-download/restore-file/autosave-dir` 是纯 UI 动作，`bindToolbar` 用 if 链逐个特判 |
| 修复（v0.2.0） | UI 动作改用 `data-action`（open-add / backup-download / restore-file / open-paste / autosave-dir），真命令保留 `data-cmd`；`bindToolbar` 先处理 action 再回灌 cmd |
| 现状 | 新增按钮不必再往 if 链里塞特判；`data-cmd` 里只剩能真正 `runCommand` 的字符串 |
| 风险 | 低（test16 M5.1–M5.6 守着） |

### M6 · 各 catch 的错误策略不统一（原 24 处，现 35 处 try/catch） —— ✅ 已修（v0.2.1）

| 项 | 内容 |
| --- | --- |
| 证据 | 部分报给用户（`line`/`fsLog`），部分静默 `catch(e){}` 或仅注释"忽略"（`requestPermission`/`persistDirHandle`/`armAutoReconnect`/IDB 读写） |
| 修复（v0.2.1） | 三档写进源码顶部的策略块并逐处标注：**E1 用户可见**（终端提示）、**E2 可降级**（留痕统一走新入口 `errWarn(tag,e)`）、**E3 预期失败**（静默 + 注释写明原因）；7 处 `try{console.warn(...)}catch(_e){}` 套娃删除 |
| 现状 | 35 处 try/catch（另 1 处 Promise `.catch`）全部带档位标注；`test16` M6.1–M6.7 扫源码（无空 catch、无嵌套 `catch(_e)`、每个 catch 都有 E 标注、E2 必带 `errWarn`），`m_m6_untagged` 守着 |
| 风险 | 低 |

### M7 · "版本"一词 3 种含义 —— ✅ 已修（v0.2.0）

| 项 | 内容 |
| --- | --- |
| 证据 | `APP_VERSION`（应用版本，界面/config 显示）、`serializeState().version:2`（备份**格式**版本）、git tag；`restoreFromText` 校验了 `app` 字段却**完全不校验 `version`**（新旧格式被同等对待） |
| 修复（v0.2.0） | 新增 `BACKUP_FORMAT = 2` 并由 `serializeState()` 写入；`assertBackupFormat()` 对"格式比本应用新"的备份直接拒绝并说明；无 `version` 的旧备份按 v1 兼容 |
| 现状 | `APP_VERSION`（应用）与 `BACKUP_FORMAT`（数据格式）彻底分开；导入预览里也显示格式版本 |
| 风险 | 低（test16 RP10–RP13、`m_restore_version`） |

### M8 · 多步变更无原子性 —— ✅ 已修（v0.2.1）

| 项 | 内容 |
| --- | --- |
| 证据 | `mutate()`（L533）只做快照比对、不回滚；`restoreFromText` 内先写 settings 再写 records，中途抛错会留下"设置新、记录旧"的半更新状态（目前靠 `normalize*` 足够防御，但模式本身脆弱） |
| 修复（v0.2.1） | `mutate()` 带上事务语义：`fn` 抛错 → 用改前快照整份回滚、恢复 `pendingCommit`、异常**原样上抛**（不吞错）；`restoreFromText` 的 settings / records / seq / 钱包四处写入整体入事务 |
| 现状 | 回滚不压撤销步、不清 redo、不落盘；`test16` M8.1–M8.9（含"导入写到 wallets 时炸掉"的真实半更新场景），`m_m8_rollback` / `m_m8_swallow` 守着 |
| 风险 | 中（要小心不要掩盖错误：回滚后仍需把异常抛给 `runCommand` 播报） |

---

## 5. ⚪ 低优先级（清理类）

| ID | 问题 | 证据 | 状态 |
| --- | --- | --- | --- |
| **L1** | 死函数/死参数：`boxLines`、`hr`、`tableRow`、`periodSpend`、`catNameOfRecord`、`recordMoneyInv`、`recordHistory`、常量 `INVEST_SHARE`、`printSummaryReport` 的 `budgetRef` 形参（4 处传参、函数体内从未读取）、`buildReportText` 里 `md? money : money` 恒等三元 | 定义后全文件无调用 | ✅ **已删**（v0.0.5 · P1） |
| **L2** | 死 CSS：`.line0~.line5`、`.lvl-0~.lvl-4`、`table.kv`、`.tag`、`.bar-track`、`.bar-fill`、`.error` | 无任何 JS 生成这些类名 | ✅ **已删**（v0.0.5 · P1） |
| **L3** | 重复表达：`row()` 助手两份逐字节相同 → 已合并；**提示符用两种写法表达同一件事**（footer 分片，`echoCommand` 整串） | 修复前 `user@budget` 字面量 1 处 + footer 分片 1 处 | ✅ **已修**（v0.2.0：`PROMPT_*` 常量 + `buildPrompt()` / `mkPromptSpan()`，页脚与回显共用；`.prompt` 死 CSS 移除） |
| **L4** | 记录字段 `created` **只写不读**（`normalizeRecords`、`makeRecord` 写入，无任何展示或计算使用） | 3 处 | ✅ **已修**（v0.2.2）：补记/预记时 `list` 行尾显示 `· 创建:YYYY-MM-DD`；CSV 末列追加 `created`；报告导出自带「创建:」（test16 CR1–CR7、`m_created_list` / `m_created_csv`） |
| **L5** | `state.seq` 与记录 id 只靠约定 | v0.0.4 已统一为 `seq = max(备份 seq, 记录最大 id)` + 重复/缺失 id 自动顺延 | ✅ **已修**（v0.2.2）：`allocRecordId()` 是唯一推进 `state.seq` 的入口，`makeRecord()` 经它取号（test16 ID1–ID5、`m_id_alloc`） |
| **L6** | 仓库形态：新增的 `release-notes/` 是首个未提交子目录，规范未定 | `git status` → `?? release-notes/` | ✅ **已纳入仓库**（`release-notes/v0.0.4.md` 随 v0.0.5 补交；回归装置同时移入 `tests/`，见 §7） |
| **L7** | 注释分区风格混用：`/* ===== X ===== */`、`/* --- x --- */`、`/* ---------- x ---------- */` | 全文件 | ✅ **已修**（v0.2.2）：82 处分区标题（CSS 与 JS）统一为 `/* ===== 标题 ===== */` 一种写法（test16 L7.1–L7.4、`m_comment_style`） |
| **L8** | 数据表里混入控制哨兵 `__HEADER`/`__INFO` | 原 `HELP_LINES` 结构 | ✅ **已消**（随 M1 改为结构化 `COMMANDS`） |

---

## 6. 建议实施顺序

| 优先级 | 动作 | 收益 | 风险 |
| --- | --- | --- | --- |
| **P0** | ~~**H4** 收口"改数据 → commit（save + refresh）"~~ | 根除"改了没刷新"一整类缺陷 | ✅ **已完成（v0.09-rev.2）** |
| **P1** | ~~H1 颜色令牌~~ / ~~H2 统一表格~~ | 主题单点可改、列宽统一 | 已完成 |
| **P2** | ~~M1 命令登记表~~ / ~~M2 语义槽位~~ | 消除命令清单与补全漂移 | 已完成 |
| **P3** | ~~**H3** 分类真相来源收敛~~（✅ v0.0.12 P1）+ ~~**L6** 仓库规范~~（✅ v0.0.5） | 自定义类别行为可预期 | 已完成 |
| **P4** | ~~**M3** 解析入口收敛~~ + ~~**M4** 弹窗 ID 规范~~ | 输入校验一致、新弹窗不再漏色 | ✅ **已完成（v0.2.0 / v0.2.1）** |
| **P5** | ~~**M5/M6/M7/M8**~~ + ~~H5~~（v0.09-rev.1）+ ~~剩余低项（L4/L5/L7）~~ | 边界清晰、错误策略统一、通道对称 | ✅ **M5–M8 已完成（v0.2.0 / v0.2.1），L4/L5/L7 已完成（v0.2.2）** |

**共同风险提示**：这些都是"横向重构"，改动面大。护栏是现成的 ——
`test.mjs`/`test2.mjs`/`test3.mjs`/`test4.mjs`/`test5.mjs` 共 **353 条断言**（含针对 P1/M1/M2 的变异测试），
外加无头 Edge 的多分辨率截图与运行期探针。

---

## 7. 如何验证（回归护栏 · 唯一权威）

> **本节是全项目"怎么验证"的唯一存放处**：测试装置清单、跑法、验证闸门、浏览器验证、变异测试、
> 以及历年踩过的坑，都只在这里维护。`HANDOVER.md` §4 / §5.3 只写"必须验证"这条规则并指向本节。

### 7.1 测试装置（已入仓；原"头号交接风险"已关闭）

装置原先散落在 `%TEMP%\bt-harness\`（临时目录随时会被清理）且有 7 处硬编码本机绝对路径。
v0.0.5 已把它整体移入仓库并相对化：

```
tests/
  run-all.mjs        全量入口：顺序跑 16 个套件 + 按 §7.2 基线校验断言数（护栏被删/改期望值也会红）
  env.mjs            路径解析单一入口（仓库根 / index.html / README / 夹具）
  dom.mjs            极简 DOM stub（元素/classList/style/事件/localStorage）
  app.mjs            加载 index.html 内联脚本并暴露内部符号 loadApp({seedStorage, storageQuota, now, navigator, TMap})
                     （v0.0.12 起可注入浏览器定位与腾讯地图 SDK 桩, 测试全程不发网络请求）
  test.mjs   152 条  账本/周期/结转/投资池/导入导出/持久化/撤销重做 + **分摊成本 amort**(T28) + **分摊窗口口径**(T29) + **P2 导入提示/持久化诊断/导出转义**
  test2.mjs   59 条  端到端命令流/弹窗/备份数据冒烟/阈值与红绿黄圆点 + v0.0.14 首屏自动输出预算/工具栏不再留「预算进度」按钮
  test3.mjs  128 条  P1 护栏（颜色令牌一致、kvRow、自适应列宽、死代码已删、响应式 CSS）+ v0.0.11 统一视觉组件 + v0.0.12 自定义类别独立色板 + **L3 提示符单一实现**
  test4.mjs  128 条  M1 护栏（COMMANDS ↔ dispatch ↔ help ↔ 补全 ↔ README ↔ 架构文件 §1.4 双向校验 + P0 比例/金额边界 + P2 config 第四 token/help 与补全暴露）
  test5.mjs   92 条  M2 护栏（语义槽位、@日期位置无关、ghost 预览）+ amort 补全与双选项卡（含 P0 分摊预览口径；`config` 不再整体返回空）
  test6.mjs   59 条  **H5 护栏**（pay full 命令 / config 按钮 / 弹窗 edit 分支可达；双通道等价；程序化入口统一提交）
  test7.mjs  241 条  **v0.0.10 图表总结 + 合并入口护栏**（四窗口/三图型/桶金额恒等式/分摊口径/预算口径/分析与结论/空数据/双通道/日期弹窗复用/规范自检 + 同版浮层互斥 CH10 + v0.0.13 预算行按窗口覆盖的各期合计 CH11）
  test8.mjs  163 条  **v0.0.12 地点护栏**（字段归一化往返/place 命令/#地点/弹窗双通道/启动预热一次/记账同步写入/左上角 Canvas 准星/GCJ-02/缓存与撤销/合规源码断言/Key 打码 + 同版 P0 备注转义 + P1 Key/SDK/诊断/类别/place）
  test10.mjs  127 条  **v0.0.14 类别余额(信封)护栏**（总可用=当期预算×N%/可配置余额/set category 多类别原子性与 off·reset/超额只能减/使用率含分摊/预警阈值与"未超标不渲染"/顶栏与 budget 顺序/归一化与撤销/弹窗实时预览与单命令回灌 + **静默开关(nowarn 只关警告、不改口径)**）
  test9.mjs   73 条  **v0.0.13 查找护栏**（关键词 类别/备注/地点 + #编号 + 金额 等值/比较/区间/分摊总价 + 日期窗口 + 多条件 AND + 非法条件/无结果 + 合计口径 + 结果行与 list 同构 + 行内按钮 + 工具栏搜索框双通道 + 日期解析共用）
  test13.mjs  50 条  **持久化容量护栏**（localStorage 配额写满 QuotaExceededError 时 .json 仍全量落盘 / 落盘源是内存 state 而非 localStorage 副本 / 每次全量快照非增量 / 自动写盘关闭的风险路径 / 最大可记账条数换算）
  test11.mjs  70 条  **v0.0.15 周期设置护栏**（config set period|periodstart|periodend 三种写法/边界(不含今天·1 天·>366 天·非法日期)/旧写法兼容/设置页「周期持续时间」卡(= `periodModal` 面板)天数自动同步与校验不落库/补全/归一化放宽到 366/README 同步）
  test14.mjs 269 条  **v0.1.0 三页外壳 + 钱包 + 设置页护栏**（钱包归一化/迁移/备份往返/命令族/付款口径=总价且截至今天/\$钱包 位置无关/弹窗下拉/三页切换/终端回显/钱包页内联表单/设置页"同一份面板 DOM 挂载"与"数据没变不回填"/月起始日收进 config/日期校验）
  test15.mjs  94 条  **v0.1.3 仅记账模式护栏**（budget=0 语义/归一化/四个入口/应投停用且历史不清零/顶栏与理财条/记账版输出/设置页与弹窗）
  test16.mjs 100 条  **v0.2.0 护栏**（budget log 逐期明细/CSV 导出/批量粘贴导入/导入预览/批量 del·update cat/历史持久化/M3·M5·M7/L3）
  test12.mjs  65 条  **v0.0.15 经常性支出 recur 护栏**（持续×频率(日/周/周期/月)/月末夹取不漂移/分摊与单日回落/500 笔上限/一次撤销/统计口径(list·search·summary·窗口)/持久化/「记一笔」第三选项卡预览与回灌命令/编辑模式不回退）
  mutate-amort.mjs   **变异测试**: 150 组"把缺陷改回去" → 期望对应断言变红
                     （amort 9 + H5 6 + H4 4 + 图表 5 + 合并入口 5 + 视觉 4 + 地点 13 + P0 6 + 浮层互斥 2 + P1 14 + P2 8 + 查找 6 + 预算行口径 5 + 类别余额 15 + 周期设置 4 + 经常性支出 4 + 持久化容量 3 + 钱包/三页 8 + 转账 6 + 负可用差值 1 + 仅记账模式 6 + v0.2.0 8）
  gen-clean/gen-help/gen-probe/gen-tab/gen-amort/gen-window/gen-h5/gen-chart.mjs   浏览器验证用页面生成器（默认输出到系统临时目录；
                                                    gen-window / gen-chart 自带 Date 桩把时钟钉在 2027-08-30，见 §7.3）
  fixtures/user_backup.json                  **全合成**账本夹具（不含任何真实账目）
```

环境变量（都有默认值）：`BT_HTML` 换被测文件（变异测试用）、`BT_README` 换 README、
`BT_FIXTURE` 指向**本地真实备份**做"实弹冒烟"（只读，不写入仓库、不回显内容）。

> ⚠️ `BT_FIXTURE` 只适合"**不炸**"级别的冒烟：套件里有一批断言把夹具的 **settings**（周期/锚点/预算）
> 连同**冻结时钟**一起用（如 `T3.2`、`T24.1/2`），真实备份的周期配置与 2027 合成时间线不一致，必然红几条。
> 判定标准是"**没有新增崩溃/异常**"，不是"全绿"；要全绿一律用默认的合成夹具。

**冻结时钟**：`loadApp({now})` 默认 `2027-08-30`。应用大量逻辑以 `todayYMD()` 为基准，
新增断言依赖具体日期时**必须**走冻结时钟，不要写死当天日期（否则"换一天跑就全红"，F4）。

### 7.2 跑法与验证闸门（两档）

```powershell
# 全量（发版 / 跨模块改动）：顺序跑 18 个套件 + 基线校验，任一项失败/断言数不符即非 0 退出
node tests/run-all.mjs
#   ✓ 152 / 59 / 128 / 128 / 92 / 59 / 241 / 163 / 73 / 127 / 70 / 65 / 50 / 269 / 94 / 163 / 167 / 112 → 合计 2212

# 真实浏览器冒烟(可重跑, 无头 Edge/Chrome, file://, 1400 + 520): 44 条断言
node tests/browser-smoke.mjs

# 日常小更新：只跑本次改动涉及的套件 —— 这已经满足低档闸门
node tests/test5.mjs
node tests/mutate-amort.mjs   # 只在你新增/改动护栏后重跑

# 换被测文件（变异测试）／换夹具（真实数据冒烟，只读；见 §7.1 的告警）
$env:BT_HTML="C:\path\to\mutant.html";    node tests/test3.mjs
$env:BT_FIXTURE="C:\...\budget_term_backup.json"; node tests/run-all.mjs
```

**低档 · 日常小更新（只碰单个模块/命令/文案）**

```
[ ] 跑本次改动相关的套件，相关断言全绿
[ ] 手工/探针过一遍本次改动的路径（改了 UI 才需要浏览器，见 §7.3）
[ ] 新增护栏 → 变异测试：把旧缺陷改回去，对应断言必须变红（§7.4）
[ ] 隐私自检 → 提交内容里无真实账目；夹具仍是全合成
[ ] README 更新记录 + 版本号已同步
```

**高档 · 发版，或改动落在共享抽象上（跨模块）**

```
[ ] node tests/run-all.mjs  → 合计 1752 PASS / 0 FAIL（152/59/123/127/92/59/241/163/73/127/70/65/50/257/94，且与基线一致）
[ ] 改动涉及 UI/视觉 → 浏览器确认改的那块对；**发版或专门动样式**时顺带量 1400 / 900 / 520 三档，
    scrollWidth === clientWidth（适配性是发版检查项，不是每次小更新的检查项）
[ ] 改动涉及颜色/主题 → 探针确认 COLOR.* 与 CSS 令牌（js_* vs css_*）逐项相等
[ ] 新增护栏 → 变异测试全被抓住（§7.4）
[ ] 隐私自检 → 提交内容里无真实账目，夹具仍是全合成
[ ] README 更新记录 + 版本号已同步
```

**怎么判断该走哪一档**（拿不准就走高档，成本只是几十秒）

| 本次改了什么 | 档位 | 理由 |
| --- | --- | --- |
| 单个命令/单个弹窗/文案/注释/文档 | 低档 | 影响面就是它自己 |
| 某个 `doXxx()` 内部逻辑 | 低档 + 跑对应套件 | 同上 |
| `COLOR` / `kvRow()` / `COMMANDS` / `normalize*` / `investOf()` / `recDays()` 等**共享抽象** | **高档** | 所有调用方都算"被改动的模块" |
| `state` 字段、存储 key、备份格式、周期/预算/结转/投资口径 | **高档** | 破坏兼容或算错账 = 致命 |
| 准备打标签发版 | **高档** | 发版对外承诺整体可用 |

> ⚠️ 单跑一个套件时**没有"断言数 vs 基线"这道检查**（那是 `run-all.mjs` 独有的），
> 所以"护栏被悄悄删掉"只会在全量跑时暴露 —— 这就是把全量留给发版的代价。

**基线**：`run-all.mjs` 顶部的 `SUITES` 表（每个套件的期望断言数）。增删断言后必须同步它，
否则会被当成"护栏被删"而非 0 退出（F4/B10）。

### 7.3 真实浏览器验证（**仅当改动涉及 UI/视觉时做**）

生成器默认把产物写到系统临时目录（不污染仓库），也可以传第一个参数指定路径。

```powershell
# 首选: 可重跑的真实浏览器冒烟(无头 Edge/Chrome, file://, 1400 + 520 两档)
node tests/browser-smoke.mjs

$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
$t = $env:TEMP

node tests/gen-clean.mjs "$t\bt-clean.html"    # 只跑命令(含 amort) → 截图
node tests/gen-probe.mjs "$t\bt-probe.html"    # 注入探针 → --dump-dom 取值
node tests/gen-tab.mjs   "$t\bt-tab.html"      # 真实按键驱动 Tab 补全
node tests/gen-help.mjs  "$t\bt-help.html"     # 只看 help 排版
node tests/gen-amort.mjs "$t\bt-amort.html"    # 真实点击选项卡 + 输入事件 → 分摊预览/面板切换
node tests/gen-window.mjs "$t\bt-window.html"  # 分摊"窗口口径"端到端: 冻结时钟 + 真实按键 → 每日/周期/列表/总结四处取值
node tests/gen-chart.mjs "$t\bt-chart.html"    # v0.0.10 图表端到端: 冻结时钟 + 真实点击工具栏下拉 → 柱/饼 DOM、高度、配色、回灌命令
node tests/gen-ledger.mjs "$t\bt-ledger.html" boot   # v0.1.3 仅记账模式: 预置 budget=0 账本(不靠事后 budget off) → 首屏 banner / 顶栏 / 记账版 budget
node tests/gen-ledger.mjs "$t\bt-ledger-set.html" settings   # 同上, 直接切到设置页看「周期预算」卡与「不设预算」按钮

# 截图（默认 520 窄窗就够；要顺带看适配性再补 1400/900）
& $edge --headless=new --disable-gpu --no-first-run "--user-data-dir=$t\bt-ep" `
  "--window-size=520,900" --virtual-time-budget=3000 "--screenshot=$t\bt-520.png" `
  "file:///$($t -replace '\\','/')/bt-clean.html"

# 取值探针（运行期读真实 COLOR/列宽）
& $edge --headless=new --disable-gpu --no-first-run "--user-data-dir=$t\bt-ep2" `
  "--window-size=1400,900" --dump-dom "file:///$($t -replace '\\','/')/bt-probe.html" |
  Select-String '>PROBE::(.*?)::END<'
```

**验证要求**：确认**本次改动的那一块**在浏览器里真的生效即可 ——
例如"双击 `+ 记一笔` 能开、选项卡能切、预览数字与终端一致"。
**不要求**每次都把 1400 / 900 / 520 三档量一遍：适配性属于"发版或专门动样式"时的检查项，
平时由 `test3.mjs` §7 的 CSS 规则断言兜着（`HANDOVER.md` §2.7 定义了不得削弱的响应式契约）。
涉及颜色/主题时，探针里 `js_*` 与 `css_*` 应逐项相等；
涉及弹窗改动时，用 `gen-amort.mjs` 那类"真实点击 + 真实 input 事件"的探针核对
（面板显隐、标题、预览文案），别靠肉眼看截图；
涉及**按日期统计**的改动（分摊/周期/总结）时用 `gen-window.mjs`：它自带 `Date` 桩把时钟钉住
（浏览器里 `todayYMD()` 取真实当天，不钉住就会出现"过一天结论就变"，F4），
再真实按键跑 `amort`/`list`/`summary`，一次比出"每日 / 周期 / 列表 / 总结"四处的数字是否自洽。

**五个坑（都踩过）**

1. `--window-size` / `--user-data-dir` / `--screenshot` 这类"值里带逗号或带变量"的参数**必须整体加引号**：
   写 `"--window-size=$w,900"`。不加引号时 PowerShell 会把 `$w,900` 当数组拆开，Edge 收不到宽度 ——
   症状是三档宽度量出来的结果一模一样（都是默认窗口）。
2. `--virtual-time-budget` 与 `--dump-dom` 同时用可能拿不到输出；探针页**不要**用 `setTimeout` 延迟，
   直接在 `load` 事件里同步跑完再写 DOM。
3. `--dump-dom` 会把 `<script>` 源码也打出来，正则要匹配渲染后的节点文本（如 `>PROBE::…::END<`），
   别匹配到脚本源码；用 `LastIndexOf("PROBE::")` 取**最后一个**（渲染出来的那个）更稳。
4. **`--dump-dom` 的输出在管道里会丢**：`& $edge ... | Select-String ...` 有时返回 0 字节（同一命令在
   `Start-Process -RedirectStandardOutput` 下正常）。要点：用
   `Start-Process -FilePath $edge -ArgumentList @(...) -RedirectStandardOutput out.txt -NoNewWindow -Wait`，
   再读 `out.txt`。别在"输出为空"上反复重跑，先换成重定向再看。
5. `--headless=new` 的 `--screenshot` 不受上述影响（一直可用）；失败时先用一张最小页面 + `--dump-dom`
   自证 Edge 能跑，再排查被测页面。

### 7.4 变异测试（证明护栏真的有效）

写完护栏后，**故意把旧缺陷改回去**，确认对应断言会红：

```powershell
$src = "index.html"
node -e "const fs=require('fs');fs.writeFileSync('C:\temp\mut.html',fs.readFileSync('index.html','utf8').split('旧写法').join('改坏的写法'))"
$env:BT_HTML="C:\temp\mut.html"; node tests/test5.mjs      # 必须 FAIL，且失败项正是那条护栏
```

注意用 **Node 做字面替换**（`split/join`），别用 PowerShell 的 `-replace`（它是正则，`$`/`\` 会咬人）。
v0.0.6 起把这套做法写成了脚本 `tests/mutate-amort.mjs`（一次跑全部变异组、自动校验"命中恰好一次"），
新增功能时**照它加一段 `MUTANTS` 就行**，别再手搓命令。

已实测 191 组（脚本 `mutate-amort.mjs` 184 组 + 早期手工 7 组；其中 v0.2.3 类别候选菜单 5 组 + 周期编号 8 组、v0.2.2 遗留项 5 组、v0.2.1 6 组、v0.2.0 主题/趋势线 10 组 + v0.2.0 8 组、v0.1.4 余额确认 5 组），覆盖全部 **18** 个套件：

| 变异体 | 套件 | 还原的缺陷 | 应变红 |
| --- | --- | --- | --- |
| `m_color` | test3 | 只改 CSS 令牌、不动 JS 兜底值（颜色双轨 H1） | C2 |
| `m_responsive` | test3 | 删掉 `header` 的 `flex-wrap:wrap` | R header 换行 |
| `m_commands` | test4 | 登记表里抹掉 `config`（清单漂移 M1） | 6 条 |
| `m_atdate` | test5 | 让 `@日期` 重新占槽位（M2） | 5 条 |
| `m_ratio` | test | 比例区间改回开区间（端点被拒 F5） | 8 条 |
| `m_stale` | test | 失效行不再提示失效（假成功 B7） | T12.2 |
| `m_header` | test2 | 拿掉 `set budget` 后的 `refreshHeader()`（H4/F10）—— **v0.09-rev.2 后该调用点已不存在**，改由下面 3 组守护 | T21.1 |
| `m_commit_exit` | test2 | 去掉 `runCommand` 出口的 `commitIfDirty()`（H4 复发：改了也不落盘/不刷新） | 8 条 |
| `m_commit_refresh` | test2 | `commit()` 只 `save()` 不 `refreshAll()`（落盘了但界面没刷新） | T21.1/2/3 |
| `m_commit_save` | test2 | `commit()` 只 `refreshAll()` 不 `save()`（界面刷新了但没落盘） | T27.x |
| `m_investfull_commit` | test6 | `doInvestFull` 把 `commitIfDirty` 塞回执行体且自己不再提交（程序化入口改了不落盘） | 1 条 |
| `m_amort_dispatch` | test4 | 抹掉 `dispatch` 的 `amort` 分支（F2） | 1 条 |
| `m_amort_invest` | test | 投资改按**每天**算（投资被分摊，少算 N 倍） | 3 条 |
| `m_amort_days` | test | `12月` 只当 12 天（不按 30 天/月折算） | 3 条 |
| `m_amort_bounds` | test | 放宽天数上限（越界天数不再被拒） | 3 条 |
| `m_amort_tab` | test5 | 切选项卡时不换面板（点了没反应） | 4 条 |
| `m_amort_total` | test | 归一化时丢掉摊销总价（旧备份导入失真） | 4 条 |
| `m_amort_window_sum` | test | **只按记账当天求和**（其余天数的钱不计入消费 —— v0.0.7 修的那个缺陷） | 9 条 |
| `m_amort_window_rows` | test | **只按 `r.date` 筛选窗口**（窗口内其余天查不到这笔分摊） | 3 条 |
| `m_amort_day_precision` | test5 | **起始日期吸到每月 1 号**（"精确到日"被打回"精确到月"，v0.0.8 修的缺陷） | 4 条 |
| `m_payfull_cmd` | test6 | 抹掉 `doPay` 的 `full` 分支（全额投资又只剩鼠标，H5） | 6 条红 |
| `m_config_btn` | test6 | 拿掉工具栏 `config` 按钮（H5） | 1 条红 |
| `m_invest_button` | test6 | 全额投资按钮绕过命令直调 `doInvestFull`（通道再次不对称，H5） | 2 条红 |
| `m_edit_branch` | test6 | `openEdit` 不回 edit 模式（弹窗 edit 分支又成死代码，H5） | 9 条红 |
| `m_edit_submit` | test6 | 编辑提交拼成 `add` 命令（编辑变成新建一条，H5） | 2 条红 |
| `m_edit_tab_lock` | test6 | 编辑模式仍可切到分摊选项卡（编辑旧记录却新建 amort，H5） | 1 条红 |
| `m_chart_dispatch` | test7 | 抹掉 dispatch 的 `chart` 分支（命令又只剩登记表，F2） | 74 条红 |
| `m_chart_both` | test7 | `both` 退化成只画柱状图（饼图选项失效） | 14 条红 |
| `m_chart_bucket_window` | test7 | 柱桶金额又按 `r.date` 求和（分摊成本除记账当天全漏，F13） | 5 条红 |
| `m_chart_pie_count` | test7 | 饼图占比按笔数而不是按金额（¥240 与 ¥60 同宽） | 2 条红 |
| `m_report_summary` | test7 | 合并入口又丢掉总结报告（只剩图表） | 4 条红 |
| `m_report_both` | test7 | 合并入口退化成只画柱状图（要求同时出两图） | 8 条红 |
| `m_report_date_modal` | test7 | 手动输日期弹窗又拼回 `list`（选了总结却跳去消费列表） | 2 条红 |
| `m_report_date_window` | test7 | 填了具体日期却按整月统计（指定日期窗口失效） | 2 条红 |

**v0.0.12 新增 9 组地点变异**（全部命中 `test8.mjs`，实测全被抓住）：
`m_geo_normalize`（归一化丢 `place`）、`m_geo_dispatch`（抹掉 `place` 分支）、
`m_geo_commit`（回填只 `save()` 不走统一提交点）、
`m_geo_undo`（**同版 P0 修复后反转**：回填绕开 `mutate` → 地点又不可撤销、被无关 undo 清掉）、
`m_geo_amort`（分摊也自动定位）、`m_geo_coords`（坐标写进记录）、
`m_geo_fetch`（绕过官方 Geocoder 手写外部请求）、`m_geo_key`（前端硬编码 Key）、
`m_geo_toolbar`（主页切换绕过命令直改 state）。另修正了 `m_config_btn` 漂移的锚点（按钮文案早已改成「当前配置」）。

**v0.0.12 同版 P0 修复新增 7 组**（脚本共 **51 组**，全部被抓住）：`m_p0_note_escape`（弹窗备注不转义）、
`m_p0_unescape`（不还原转义备注）、`m_p0_date_last`（`@日期` 又取最后一个 token）、
`m_p0_geo_identity`（去掉记录对象引用校验 → undo 后 id 复用串记录）、
`m_p0_ratio`（`config set ratio` 又按投资比例解释）、`m_p0_amount`（去掉 `r2` 后 >0 校验）、
`m_p0_amort_preview`（分摊预览应投又按逐日累计算）。
`m_geo_undo` / `m_geo_coords` / `m_geo_amort` 的锚点随 `applyAutoPlace()` 改动同步更新。

**同版「浮层互斥」修复新增 2 组**（脚本共 **51 组**，全部被抓住）：`m_dd_exclusive`（`toggleDd()` 打开前不关其它浮层 → 多个下拉又叠在一起）、
`m_modal_exclusive`（`openOverlay()` 不关其它浮层 → 弹窗/下拉又同时打开）；对应 `test7.mjs` CH10.1–CH10.9。

> 后两组是 v0.0.7 新增：它们**打的是同一个缺陷的两个不同点**（金额求和 / 行筛选），
> 所以必须各自变红 —— 只改金额时列表里连行都看不到，只改筛选时行在但金额不对（F14 的做法）。

**四条经验**：① 变异体必须"恰好命中一次"，命中 0 次说明源已漂移，此时变异无效、不能当通过；
② 多行变异模式要按**实际行尾**归一（本机工作区是 CRLF），否则同样报"命中 0 次" —— 那是脚本自己坏了；
③ 变异点必须落在**该护栏真正断言的东西**上 —— 曾把告警文案改掉却以为能验证"失效行"护栏，
结果测试没红：那是因为该断言看的是另一个 DOM 节点的文案。**没红不等于护栏不行，先确认变异打对了地方。**
④ 变异"没红"也可能是**被另一条护栏顺手拦住了**（`m_amort_bounds` 第一次就是被"每天不足 ¥0.01"拦下），
补一条**只针对该点**的断言（上限放行/越界拒绝）才算真正守住。

### 7.5 AI 任务提示词模板（可直接复制）

```text
你在 BUDGET::TERM 仓库工作。开工前必须做：
1) 读 README.md 的「版本与更新记录」与 ARCHITECTURE-REVIEW.md
   （§1 工程骨架与索引 / §7 如何验证 / §10 最近一版对既有结论的影响）；
2) 读 HANDOVER.md §1.5（隐私纪律）、§2（不变量）、§3（改动配方）、§5（强制规范）；
3) 按 ARCHITECTURE-REVIEW §7.2 判断档位：小更新只需跑**本次改动相关的套件**（单跑，不必全量）；
   只有发版或改动落在共享抽象/存储/领域口径上，才跑 node tests/run-all.mjs 全量 + mutate-amort。

任务：<在这里写清要改什么、期望行为、不允许变的语义>

硬性要求：
- 单文件交付：只改 index.html（必要才动 README.md / ARCHITECTURE-REVIEW.md / tests/）；
- 复用既有抽象：COLOR.* / kvRow() / COMMANDS+canonicalCmd / normalize* / numeric / recDays·recTotal，
  禁止第二份实现；
- 改数据必须 save() + refreshHeader()（或走 mutate）；用户数据只用 textContent；
- 不动 LS_KEY、备份 app 字段、字段名、amount 语义、r2/r6 精度、13:2 拆池、响应式 CSS 规则；
- **不得把任何真实账本数据写进被跟踪文件**（含夹具、文档示例、提交信息、输出回显）；
  测试装置路径一律走 tests/env.mjs，不要写绝对路径；
- 补齐本模块的护栏断言（含边界与变异测试），并更新 README 更新记录与版本号；
- **不要**为一次小更新重跑整个项目，也**不要**再验证分辨率适配性。

交付时必须给我：
1) 改了哪些文件、每个改动的作用；
2) 相关套件的实际输出（PASS 数）+ 说明为何走这一档（ARCHITECTURE-REVIEW §7.2）；
3) 若改动涉及界面：这次改的那一块的浏览器证据（截图或探针；不必凑三档宽度）；
4) 若新增护栏：变异测试结果（把旧缺陷改回去 → 哪几条断言变红）；
5) 隐私自检结论（确认无真实账目入库）；
6) 仍未做/不确定的部分，明确标注，不要含糊。
```

---

## 8. 附：量化指标

| 指标 | v0.0.5 | v0.0.6 | v0.0.7 | v0.0.8 | v0.0.9 | **v0.0.10** | 说明 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `index.html` 行数 | 2609 | 2846 | 2924 | 2944 | 3007 | **3404** | 新增图表 CSS / DOM 图形 / `chart` + `report` 命令区与 `resolveWindow()` 抽公共窗口；数据结构未动 |
| CSS 令牌 / `var(--x)` 使用 | 19 / 103 | 19 / 111 | 19 / 111 | 19 / 111 | 19 / 111 | **19 / 119** | 图表复用既有令牌，未新增令牌 |
| JS `COLOR.*` 引用 / 残留颜色字面量 | 299 / 15 | 333 / 15 | 335 / 15 | 335 / 15 | 335 / 15 | **372 / 15** | 新增代码全部走 `COLOR.*` / `catColor()`（H1 未回退） |
| 命令登记行 / 命令名+别名 | 29 / 34（16+18） | 30 / 36（17 主名 + 19 别名） | 30 / 36 | 30 / 36 | 31 / 36 | **35 / 41（19 主名 + 22 别名）** | 新增 `chart` 与合并入口 `report` 两个主名（+3 别名 +2 子用法行） |
| `save()` / `refreshHeader()` / `mutate()` | 24 / 22 / 5 | 25 / 23 / 5 | 25 / 23 / 5 | 25 / 23 / 5 | 2 / 1 / 6 | **2 / 1 / 6** | `chart` 是纯派生命令，不改 `state`、不落盘（H4 未回退） |
| `catch` 块 / `innerHTML` / `Escape` 处理 | 24 / 4 / 0 | 24 / 4 / 0 | 24 / 4 / 0 | 24 / 4 / 0 | 24 / 4 / 0 | **24 / 4 / 0** | 图表区零 `innerHTML`、零新增 `catch` |
| `padEnd(2x)` 表格残留 | 0 | 2 | 2 | 2 | 2 | **2** | 均为 `renderRecordRow()` 的**行内列对齐**（H2 未回退） |
| 断言总数 | 353 | **415** | **455** | **455** | **498** | **718** | v0.0.11 相对 v0.0.10 +19：`test3.mjs` §8 统一视觉（标题/比例条/堆叠条/类别行/迷你柱）；v0.0.10 曾相对 v0.0.9 +201（`test7.mjs` 196 条 + `test4.mjs` 5 条） |
| 变异测试组数 | 7 | 13 | **16** | **16** | **26** | **35** | v0.0.10 新增 9 组（图表 4 组 + 合并入口 4 组：`m_report_summary` / `m_report_both` / `m_report_date_modal` / `m_report_date_window`），全部被抓住 |

> **v0.2.3 当前权威基线**：`run-all.mjs` 的 `SUITES` = **2212 条全绿**（152/59/128/128/92/59/241/163/73/127/70/65/50/269/94/163/167/**112**），
> `mutate-amort.mjs` **184 组变异全部被抓住**（13 组地点 + 6 组 P0 + 2 组浮层互斥 + 14 组 P1 + 8 组 P2 + 6 组查找 + 5 组预算行口径 + 15 组类别余额 + 2 组导出下拉 + 4 组周期设置 + 4 组经常性支出 + 3 组持久化容量 + 8 组钱包/三页 + 6 组钱包间转账 + 1 组负可用差值 + 6 组仅记账模式 + 8 组 v0.2.0 + 10 组 v0.2.0 主题·趋势线 + 6 组 v0.2.1 + 5 组 v0.2.2 遗留项 + 5 组 v0.2.3 类别候选菜单 + **8 组 v0.2.3 周期编号**）；
> `tests/browser-smoke.mjs` = **44 条全绿**（无头 Edge，1400 / 520 两档）。上表是各版历史快照，
> 历史时点：840/42 → 871/51 → 896/55 → 948/69 → 971/77 → 1046/83 → 1078/88 → 1182/101 → 1209/103 → 1212/105 → 1282/109 → 1399/116 → 1621/124 → 1654/130 → 1658/131 → 1752/137 → 1764/142 → 1870/150 → 2006/160 → 2030/166 → 2074/173 → 2100/176 → **2212/184**；一切数字以 `run-all.mjs` / `mutate-amort.mjs` 的实际输出为准。
>
> v0.2.3 时点：`index.html` 8834 行、断言 **2212** 条 / 18 套件、变异 **184** 组、浏览器冒烟 **44** 条、
> 命令 **50 个名字**（未新增命令）；`catch` 块 35 处（另有 1 处 Promise `.catch`），全部带 E1/E2/E3 档位标注。
> v0.2.2 时点：断言 2074 条 / 变异 173 组 / 浏览器冒烟 22 条。

### 8.1 测试装置自身的量化（增删护栏时同步这里与 `run-all.mjs` 的基线表）

| 套件 | v0.0.5 | v0.0.6 | v0.0.8 | v0.0.9 | v0.0.10 | v0.0.12 | **v0.0.13** | 责任范围 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `test.mjs` | 78 | 110 | **138** | 138 | 138 | 152 | **152** | 账本/周期/结转/投资池/导入导出/持久化/撤销重做 + `amort`(T28) + 分摊窗口口径(T29) + P2 导入/持久化/导出（+14） |
| `test2.mjs` | 55 | 55 | 55 | 55 | 55 | 55 | **55** | 端到端命令流/弹窗/备份冒烟/阈值与圆点 |
| `test3.mjs` | 84 | 84 | **85** | 85 | 114 | 123 | **128** | P1 护栏：颜色令牌/`kvRow`/自适应列宽/死代码/响应式 + 统一视觉组件 + v0.0.12 自定义类别色板（+9；v0.2.0 +5 = 提示符单一实现） |
| `test4.mjs` | 79 | 85 | 85 | 85 | 101 | 121 | **127** | M1 护栏：登记表 ↔ dispatch ↔ help ↔ 补全 ↔ README ↔ 架构文件 §1.4 命令表（v0.0.12 +2 = `place`/`where`；同版 P0 +8 = 金额/比例口径；P2 +10 = config 第四 token/help/补全；v0.0.13 +2 = `search`/`find`） |
| `test5.mjs` | 57 | 81 | **92** | 92 | 92 | 92 | **92** | M2 护栏：语义槽位/`@日期`/ghost + `amort` 补全与双选项卡 + 起始日精确到日（同版 P0 +1 = 预览口径；P2 断言改写至 92） |
| `test6.mjs` | — | — | — | **43** | 59 | 59 | **59** | **H5 护栏**：双通道对称 + 程序化入口统一提交 |
| `test7.mjs` | — | — | — | — | 197 | 206 | **238** | **v0.0.10 图表总结 + 合并入口**：四窗口/三图型/分摊口径/预算口径/分析与结论/空数据/双通道/日期弹窗复用（同版浮层互斥 +9 = CH10；**v0.0.13 +32 = 预算行按窗口覆盖的各期合计 CH11**） |
| `test8.mjs` | — | — | — | — | — | 163 | **163** | **v0.0.12 地点**：字段/命令/弹窗/mock 定位/GCJ-02/统一提交点/合规断言（P0 +13 = 备注转义/异步回填；预热重构 +25；**P1 +43 = Key/SDK/诊断/类别/place**） |
| `test9.mjs` | — | — | — | — | — | — | **73** | **v0.0.13 查找**：关键词（类别/备注/地点）/#编号/金额（等值/比较/区间/分摊总价）/日期窗口/AND/非法条件/无结果/合计口径/结果行与 list 同构/行内按钮/搜索框双通道 |
| **合计** | 353 | 415 | **455** | **498** | 756 | 971 | **1078** | v0.0.13 列为该版时点值；增删后必须同步 `run-all.mjs` 顶部 `SUITES` 基线 |
| `test10.mjs` | — | — | — | — | — | — | **—** | **v0.0.14 类别余额（信封）**新增 **127** 条（口径/命令原子性/超额只减/使用率含分摊/预警阈值与不渲染/顶栏顺序/归一化/弹窗实时预览/静默开关只关警告） |
| `test11.mjs` | — | — | — | — | — | — | **—** | **v0.0.15 周期设置**新增 **70** 条（命令登记/help/三种写法/边界/旧写法兼容/「配置周期」弹窗实时天数与校验/补全/归一化放宽/README） |
| `test12.mjs` | — | — | — | — | — | — | **—** | **v0.0.15 经常性支出**新增 **65** 条（持续×频率四单位/月末不漂移/分摊与回落/500 笔上限/一次撤销/统计口径/持久化/第三选项卡预览与回灌） |
| `test13.mjs` | — | — | — | — | — | — | **—** | **持久化容量** 新增 **50** 条（写满时 `.json` 仍全量落盘/全量快照/取自内存 state/关自动写盘的风险/最大可记账条数） |
| `test14.mjs` | — | — | — | — | — | — | **—** | **v0.1.0 三页外壳 + 钱包 + 设置页** 新增 **220** 条，v0.1.1 转账 +33 条 = **253** 条，同版负可用差值修复 +4 条 = **257** 条（归一化/迁移/备份/钱包命令/付款口径/\$钱包/负可用按 0 计/弹窗下拉/页面切换/回显/页内表单/面板挂载/回填时机/月起始日/日期校验） |
| `test15.mjs` | — | — | — | — | — | — | **—** | **v0.1.3 仅记账模式** 新增 **94** 条（`budget=0` 语义与归一化/四个命令入口/应投停用且历史应投与已投不清零/顶栏与理财条/记账版 `budget`/`summary`·`chart`·`report`·`export`·`forecast`·`assets`/设置页与弹窗/消费口径一致/预算模式回归） |
| `test16.mjs` | — | — | — | — | — | — | **—** | **v0.2.0** 新增 **100** 条（`budget log` 口径/只读/limit/仅记账形态 · CSV 导出 BOM/转义 · 批量粘贴解析与一步撤销 · 导入预览差异/版本拒绝 · 批量 `del`/`update cat` · 历史持久化与 `Ctrl+R` · M3 解析入口 · M5 `data-action` · M7 `BACKUP_FORMAT`）；v0.2.1 再 +24 = 124 条；**v0.2.2 再 +39 = 163 条**（金额边界 AM1–AM17 / created CR1–CR7 / allocRecordId ID1–ID5 / 注释规范 L7.1–L7.4） |
| `test17.mjs` | — | — | — | — | — | — | **—** | **v0.2.0** 新增 **136** 条（终端配色：名字解析/命令/撤销重做/备份往返/设置页回灌/主题 CSS 只含颜色令牌/JS 无新增颜色字面量/色板重建/重绘替换 · 趋势线：参数解析/累计口径恒等式/单独出图/叠加/默认不出现/单桶提示/重画摘旧节点/补全）；**v0.2.3 +31 = 167 条**（自绘类别候选菜单 TH51–TH73 + 真实事件接线 EV1–EV8） |
| `test18.mjs` | — | — | — | — | — | — | **—** | **v0.2.3 周期编号** 新增 **112** 条（以账本起点为 #1 的正算/逆算与发放链同口径：滚动/按月/月起日/epoch 吸附 · 顶栏 `周期#N` · 「手动输日期」弹窗周期编号输入与提示区对应日期/优先级/校验/归一化/回灌 · `@周期#N` 命令通道 list/search/summary/chart/report）；**当前合计 2212 条 / 18 套件，变异 184 组，浏览器冒烟 44 条** |

---

## 9. 文档分工与维护

### 9.1 分工（**避免同内容两处维护**）

| 内容 | 唯一存放处 | 另一个文件怎么处理 |
| --- | --- | --- |
| 代码分区 / 数据流 / 存储 / 命令表 / 符号索引 / 术语表 | **本文件 §1** | `HANDOVER.md` 只索引，不重复 |
| 怎么验证：装置清单 / 跑法 / 两档闸门 / 浏览器手法 / 变异测试 / 提示词模板 | **本文件 §7** | `HANDOVER.md` §4/§5.3 只写规则并指向本节 |
| 21 条问题清单与状态、实施顺序、量化指标 | **本文件** §3–§6、§8 | — |
| 每版"对既有结论的影响" | **本文件 §10** | `README.md` 写面向用户的更新记录 |
| 不可破坏的不变量、改动配方、AI 强制规范、失败模式、提交/发版纪律 | **`HANDOVER.md`** §2/§3/§5/§6 | 本文件不重复 |
| 隐私纪律细则、本机权限/代理、Git 状态与历史脱敏、政策修订历史 | **`HANDOVER.md`** §1.2/§1.4/§1.5/§8 | 本文件只提"公开仓库"这一事实 |
| 面向用户的用法与功能说明 | **`README.md`** | 两份内部文档都不重复用户文档 |

> **新内容放哪里**：是"**怎么验证 / 代码长什么样**"→ 本文件；是"**不许怎么做 / 改了要遵守什么**"→ `HANDOVER.md`。
> 两边都别写第二份：写指针。

### 9.2 本清单的维护

- 每次修掉一条：把对应表格里的状态改为 `✅ 已修（版本）`，并在"修复"栏写清做法与相关符号。
- 新增发现：追加同类 ID（H/M/L + 序号），并补"证据（符号名）→ 影响 → 建议 → 风险"四段。
- 行号会随代码漂移，**以符号名为准**；重构后可顺手更新第 8 节的量化指标与 §1.1/§1.5。
- 每版收尾在 §10 追加一节"本版对既有结论的影响"（新代码是否引入重复、护栏是否被触发、哪些债变好/变坏）。
- 本节只维护**已验证的事实**；"打算怎么做"写进 `HANDOVER.md` §6 的技术债与顺序。

---

## 10. 各版变更对既有结论的影响

### v0.2.3：类别候选菜单改自绘浮层（替代原生 datalist）+ 滚动修复；追加周期编号（周期#N）与手动输周期

| 既有结论 | 本版影响 | 依据 |
| --- | --- | --- |
| 类别候选走原生 `<datalist id="catlist">`（v0.2.2 给 option 补 label/textContent + 重绑 list） | 原生 datalist 动态重建后部分 Chromium/Edge 不弹候选（v0.2.2 修复不可靠）→ **弃用 datalist**，改为固定定位自绘浮层 `#catPop`（`.catpop`/`.catopt`/`.catdot`），数据仍来自 `knownCategories()` | test17 TH51–TH73、EV1–EV8、test8 P1.28/P1.32/P1.33、`m_catpop_text` / `m_catpop_source` / `m_p1_cat_source` |
| 下拉可滚动（无要求） | 滚动修复：容器不拦 `mousedown`（滚动条可拖）、scroll 只收起浮层外滚动、`overscroll-behavior:contain`、限高自适应翻转 | test17 TH69–TH73、`m_catpop_scroll` / `m_catpop_scrollbar` / `m_catpop_mousedown`、`browser-smoke` 44 条 |

**v0.2.3 追加：周期编号（周期#N）与手动输周期**

| 既有结论 | 本版影响 | 依据 |
| --- | --- | --- |
| 顶栏「周期」列只有起止日期；周期只在 `budget log` 里按期数列出，无编号概念 | 新增 `periodIndex()` / `periodByIndex()`：以 `settings.epoch` 所在期为 #1，滚动按 `lengthDays` 步进、按月按月份差；顶栏「周期」列标签显示 `周期#N`，值仍是起止日期；纯派生不落盘 | test18 PN1/PN2/PN3、`m_period_index` / `m_period_by_index` / `m_period_by_index_month` / `m_period_header` |
| 「手动输日期」弹窗只有日期、月份两个输入 | 新增 `d_period` 周期编号输入框：`periodRefInput()` 单一解析（裸数字 23 / #23 / 周期#23 / 第23期 / p23；1~5000）；提示区显示 `周期#N 对应日期: 起 ~ 止（共 N 天 · 已结束/当前周期/尚未开始）`；日期→月份→周期优先级；非法输入黄色报错并阻止提交；失焦归一 `#2`；提交回灌 `@周期#N` | test18 PN4/PN6、`m_period_hint` / `m_period_input_re` |
| 日期条件只有 `@YYYY-MM-DD` / `@YYYY-MM` / `@today` / `@period` / `@month` | `dateCondOf()` 增加 `@周期#N`（含 `@#23` / `@p23` / `@第23期`）→ 整段周期区间；`resolveWindow()` / `parseChartArgs()` 兼容周期 ref，`list`/`search`/`summary`/`chart`/`report` 同一入口 | test18 PN5、`m_period_cmd` / `m_period_report` |
| 版本号 / 存储结构 / 备份格式 | 不变（仍 v0.2.3）；周期编号不新增字段 | release-notes v0.2.3 |

### v0.2.2：类别候选修复 + 遗留项收口（L4 / L5 / L7 + 记录命令金额口径）

| 既有结论 | 本版影响 | 依据 |
| --- | --- | --- |
| 换主题后类别候选沿用旧 datalist（下拉不弹） | `refreshCatlist()` 每个 option 写 `value`/`label`/`textContent`，重建后对 4 个引用输入框解绑 `list` → 强制重排 → 重绑 | test17 TH51–TH55、`m_catlist_label` / `m_catlist_rebuild` |
| M3 "数字解析一套口径"（v0.2.0） | 补齐记录类命令 `doAdd`/`doUpdate`/`doAmort`/`doRecur`/`walletAdd` 与两个弹窗预览：`add 0.001` 不再落成 ¥0.00 空记录，千分位命令行同样可填 | test16 AM1–AM17、`m_add_zero_cent` / `m_parse_comma` |
| L4 `created` 只写不读 | 补记/预记时 `list` 行尾显示 `· 创建:YYYY-MM-DD`；CSV 末列追加 `created`（既有列序不变）；报告已含「创建:」 | test16 CR1–CR7、`m_created_list` / `m_created_csv` |
| L5 记录 id 只靠约定 | 新增 `allocRecordId()` 唯一取号并推进 `state.seq`；`makeRecord()` 经它取号；normalize 仍抬到 `max(seq, 最大 id)` | test16 ID1–ID5、`m_id_alloc` |
| L7 注释分区三种写法混用 | 82 处分区标题注释（CSS 与 JS）统一为 `/* ===== 标题 ===== */`；只动标题行 | test16 L7.1–L7.4、`m_comment_style` |
| 真实浏览器验证缺口（§7.3 / HANDOVER §6.2） | 新增可重跑探针 `tests/browser-smoke.mjs`：无头 Edge 真实输入事件跑 1400/520，22 条断言 | `node tests/browser-smoke.mjs` 全绿 |

### v0.2.1：M4 弹窗规范 / M6 错误策略 / M8 事务化（纯结构，不动口径）

| 既有结论 | 本版影响 | 依据 |
| --- | --- | --- |
| 弹窗样式按 9 个 ID 逐条列、控件 ID 有 3–5 套前缀（M4） | 骨架收成 `.mwrap` + `.mbox` 两个类；控件 ID 统一 `#<名字>Modal` + `#<名字>_<字段>` / `_ok` / `_cancel`；按钮颜色只留 `.mbtns button.primary/.danger/.accent/.ghost` 四个语义类（按 ID 设色的十余条规则删除） | test16 M4.1–M4.8、`m_m4_skeleton` / `m_m4_btn_class` / `m_m4_id_prefix` |
| 35 处 try/catch 各行其是：报/静默/套娃 console.warn（M6） | 三档 **E1 用户可见 / E2 可降级 / E3 预期失败** 逐处标注；新增 `errWarn(tag,e)` 单点留痕；7 处 `try{console.warn}catch(_e){}` 删除。用户可见文案与位置不变 | test16 M6.1–M6.7、`m_m6_untagged` |
| `mutate()` 只压快照、不回滚（M8） | `mutate()` 事务化：`fn` 抛错 → 改前快照整份回滚 + 恢复 `pendingCommit` + 异常原样上抛；不压撤销步、不清 redo、不落盘。`restoreFromText` 的 settings/records/seq/钱包四处写入整体入事务 | test16 M8.1–M8.9、`m_m8_rollback` / `m_m8_swallow` |
| 注释纪律（§5.4：index.html 注释不带版本号） | 清掉 `index.html` 里残留的 `(v0.2.0)` 标记，只保留"当前规则" | 文档自检 |
| 回归装置 | `test16` +24 → **2030 条 / 17 套件**；`mutate-amort` +6（**166 组**）全被抓住 | §7.1、§7.2、README v0.2.1 |

### v0.2.0：逐期明细 / 明细 CSV / 批量粘贴 / 导入预览 / 批量操作 / 历史持久化 + M3·M5·M7

| 既有结论 | 本版影响 | 依据 |
| --- | --- | --- |
| 预算口径只在 `budget` / 顶栏 / `summary` 里出现 | 新增**只读** `budget log`：`budgetHistory()` 逐期复用 `effectiveBudget` / `collectWindow` / `grantedTotalAt` / `totalChargeAt`，不新算一套；仅记账模式换成消费/笔数三列 | test16 BL1–BL18、`m_budgetlog_window` |
| 导出只有总结报告（md/txt） | 新增 `export csv`：`buildLedgerCsv()` 全量明细，BOM + CRLF + RFC4180 转义；不改任何账本字段 | test16 CS1–CS10、`m_csv_escape` |
| 记账只能一条一条 `add` / 弹窗 | 新增 `import` + 粘贴面板：`parseImportText()` 识别 CSV/TSV/空格，列顺序自由；整批一次 `mutate` = 一步撤销；命令通道 `import <一行>` 复用同一解析 | test16 PI1–PI20、`m_parse_comma` |
| 导入 .json 直接整份覆盖 | 改为**先预览再确认**：`restorePreviewData()` 纯函数算新增/消失/同编号覆盖；`openConfirm()` 只接收文本行；取消不改账本 | test16 RP1–RP9 |
| 备份 `version` 字段被忽略 | 新增 `BACKUP_FORMAT`（=2）与 `assertBackupFormat()`：旧备份（无 version）按 v1 兼容，格式更新直接拒绝 | test16 RP10–RP13、`m_restore_version` |
| `del` 一次一条 | 支持 `3` / `#3` / `3,5` / `3-7`；任一 token 非法整条中止（不删一半）；仍是一条撤销 | test16 BD1–BD8、`m_batch_del_first` |
| 类别是自由文本，没有合并入口 | `update cat <旧> <新>` 批量改类别，`categoryBudget` 相加、`categoryMute` 保留；一步撤销 | test16 BD9–BD12 |
| 命令历史只在内存 | 独立键 `budget_term_hist_v1`（200 条上限），geokey 命令不落盘；`Ctrl+R` 反向搜索 | test16 HS1–HS7、`m_hist_cap` |
| 数字解析 4 套（M3） | 收口为 `parseAmount`（含千分位）/ `parsePercent`（0~100）/ `parseIntIn`（整数区间）；`set alert` 不再把 `8e2` 收成 800 | test16 M3.1–M3.13 |
| 工具栏 `data-cmd` 混装命令与 UI 动作（M5） | 拆成 `data-action`（本地动作）与 `data-cmd`（真命令），`bindToolbar` 两个分支 | test16 M5.1–M5.6、`m_toolbar_close_hardcoded` |
| 提示符两套写法（L3） | 页脚与 `echoCommand` 共用 `buildPrompt()` / `mkPromptSpan()`，文字来自 `PROMPT_USER/HOST/PATH`；源码里不再有 `user@budget` 字面量 | test3 L3.1–L3.5、`m_prompt_dup` / `m_prompt_footer` |
| 回归装置 | `test16` 新增 **100** 条、`test3` +5 条 → **2006 条 / 17 套件**；`mutate-amort` +8（**150**）全被抓住 | §7.1、§7.2、README v0.2.0 |

### v0.2.0 追加：终端配色主题 + 趋势线（折线）

| 既有结论 | 本版影响 | 依据 |
| --- | --- | --- |
| 颜色只有一个真相来源：`COLOR` / `:root` 令牌（H1 已修） | **加强**：令牌名收进 `COLOR_VARS`（启动读取与换主题重读共用）；JS 里仍无新增颜色字面量（`test3` C6 仍是 23 个）。CSS 里 30+ 处硬编码 `rgba()`/`#xxxxxx` 改为 `color-mix(in srgb, var(--令牌) N%, …)` —— 否则换主题后悬停/高亮/占位仍是旧配色 | test3 C1–C9、test17 TH60–TH69、`m_theme_js_hex` / `m_theme_css_layout` |
| 类别配色由 `PREDEFINED` / `CAT_PALETTE` 派生 | 新增 `rebuildPalettes()`：换主题后原地重建 `CAT_PALETTE` 前 6 位、`PREDEFINED`、`LEVEL_COLOR`（都是启动快照型常量）。`PREDEFINED.set` 现在**只出现在 `rebuildPalettes()` 里**（test8 P1.33 相应收紧为"恰好 1 次且在该函数内"） | test8 P1.33、test17 TH70–TH73、`m_theme_palette` |
| 已输出内容不参与后续刷新 | 换主题时 `repaintThemeColors()` 遍历 DOM，把行内 style / SVG `fill`·`stroke` 里的旧令牌值精确替换成新值（`#rrggbb`、`rgba(r,g,b,`、`rgb(r, g, b)` 三种写法）；`syncTheme()` 挂进 `refreshAll()`，撤销/重做/导入自动同步 | test17 TH74–TH82、`m_theme_repaint_rgba` / `m_theme_sync` |
| 设置项一律走 `defaultSettings → normalizeSettings → 命令 → 配置输出 → 补全 → README`（§3.3） | `settings.theme` 按同一套配方落地；非法值回落 `default`；`config` 多一行「终端配色」；「设置」页新增一张无面板的卡片（`SETTING_CARDS` 第 7 张），按钮回灌 `set theme …` | test17 TH20–TH50、test14 G1/G4/G32 |
| `chart` / `report` 的输出结构 | **默认逐字不变**：趋势线只在写了 `trend` / `+trend`（`叠加`）时才出现；`parseChartArgs` 多一个 `overlay` 字段与 `trend` 图型 | test17 TR1–TR7 / TR30 / TR46、`m_trend_overlay_default` |
| 图形块共用一套视觉语言（柱/饼/条） | 新增 `trendSeries()`（**累计口径**唯一入口）+ `drawTrendSvg()`（叠在 `.chart-bars` 上，x 取柱列真实中心）+ `redrawTrend()`（resize 随柱高重画）+ `dropTrendSvg()`（重画前必须摘旧节点 —— 浏览器实测踩过：靠桩属性判断父子关系会摘不掉，两条线叠在一起）。累计参考线用**灰色**虚线，避免与"日均预算参考"那条黄色虚线撞脸 | test17 TR10–TR26、`m_trend_cum` / `m_trend_ref` / `m_trend_redraw`、Edge headless 实测 |
| 回归装置 | `test17` 新增 **136** 条 → **2006 条 / 17 套件**；`mutate-amort` +10（**160**）全被抓住；新增 `tests/gen-theme.mjs` 浏览器探针 | §7.1、§7.2、README v0.2.0 |

### v0.1.4：余额确认 —— 金额超过所选钱包余额时提示「余额不足」

| 既有结论 | 本版影响 | 依据 |
| --- | --- | --- |
| 钱包余额 = 存入 − 取出 − 已付支出（总价、截至今天），纯派生 | **未改**。新增只读判定 `walletFunds(id, amount, date)`：余额取 `walletBalanceAt(id, date)`（按**记账日**，与转账同一口径），金额取**总价**（分摊比总价）| test14 J1–J9 |
| 钱包转账的余额校验 = 硬约束 | 改为复用同一份 `walletFunds()`（`walletBalanceAt` 不再在转账里单点调用），文案与"整笔拒绝"行为不变 | test14 I15、`m_xfer_balance` |
| `add` / `amort` 的终端回执 | 余额不足时在 `✓ 已记入` 之后**多一行** `⚠ 钱包「X」余额不足 …`；**不改**记录字段、撤销步数、统计口径（只提示不拦账） | test14 J3、`m_bal_hint_add` / `m_bal_hint_amort` |
| 「记一笔」单笔消费面板 | 新增 `#f_hint`（`mhint bad` 样式）；`updateAddHint()` 在 `setModalTab()` / 金额 / 日期 / 钱包下拉变化时重算，与终端同一句措辞（`walletShortSegs`）；**编辑态不提示**（`update` 比改后金额，而余额已扣过原金额 → 直接比会误报）。提交仍拼命令回灌 `runCommand` | test14 J10–J12、`m_bal_hint_live` / `m_bal_hint_edit` |
| 「按记账日判余额」 | 未来到账的钱能付当天的账；用"今天"的余额判未来支出会误报 —— 判定必须走 `walletBalanceAt` | test14 J6、`m_bal_hint_today` |
| 命令表 / 参数补全 | **不变**：只改 `add` / `amort` 的说明文字，无新主名/别名/参数 | test4、test5 |
| 回归装置 | `test14` +12（**269**）；`mutate-amort` +5（**142**）全被抓住；全量 **1764** 全绿 | §7.1、§7.2、README v0.1.4 |

### v0.1.3：不设预算时的仅记账模式 —— 没有预算就只记流水

| 既有结论 | 本版影响 | 依据 |
| --- | --- | --- |
| `settings.budget` 必须是正数（缺失/非法回落默认） | **改为 `0` 合法** = 未设预算；`0.001` 这类会被 `r2` 抹成 0 的输入仍判非法 → 回落默认（避免"想设一分钱"被静默切成仅记账） | `normalizeSettings`、test15 A2–A4 |
| `effectiveBudget()` 只看当期覆盖与默认预算 | 新增前置判定：`!budgetOn()` 恒返回 0（`periodBudget` 覆盖**保留但不生效**，切回预算即恢复） | test15 A6–A10 |
| `investOf()` 一律按 `消费 ÷ N` 拆 13:2 | 仅记账模式恒返回应投 0；**历史记录不清零**是硬约束：`normalizeRecords()` 保留原 `mm/idx`、`recomputeAllInvest()` 与 `update` 跳过，已投金额不被 `Math.min` 夹成 0 | test15 C1、C13–C18、`m_ledger_keep_hist` |
| 顶栏固定 8 格（含应投/已投/可用/总资产/发放进度） | 仅记账改为 6~7 格（消费/笔数/日均/钱包余额），理财条 `display:none`（自身是 flex，不能用 `hidden`），周期预算圆点与类别预警不渲染 | test15 D1–D4、`m_ledger_budgeton` |
| `budget` / `summary` 必出预算行 | 仅记账走 `showLedgerBudget()`；`summary`/`report` 表头改「记账总结」，只留消费/笔数/类别/分摊/日均；`chart` 不画参考线、不报使用率；`export` 不留"自动投资换算"段 | test15 D5–D17 |
| `assets` 的现金 = 预算可用余额 | 仅记账改用**钱包余额合计**（`availableBalance` 此时是 `0 − 消费`，当现金用会显示负数） | test15 D18 |
| `set category` 只校验额度不超池 | 仅记账直接拒绝配置（没有可分配池），查看仍可用并标注模式；`catAlertList()` 返回空 | test15 C10–C12b、`m_ledger_catalert` |
| `pay` / `pay full` 总能标记投资 | 仅记账拒绝并提示；历史 `moneyInv/indexInv` 原样保留 | test15 C7–C9 |
| 命令表 49 个名字 | **不变**：`budget off` 是子命令（`COMMANDS` 里 `sub:true` 一行 + `argCandidates` 补全），不新增主名/别名 | test5 M2.35、test4 |
| 回归装置 | `test15` 新增 94 条 → 1752 条 / 15 套件；`mutate-amort` +6（137）全被抓住 | §7.1、§7.2、README v0.1.3 |

### v0.1.2：预算可用为负时的钱包对照修复 —— 对照差值不超过钱包余额

| 既有结论 | 本版影响 | 依据 |
| --- | --- | --- |
| `walletBudgetCompare()` 的 `diff = 钱包 − 预算可用` | 只对非负可用余额做差；负可用按 0 计（`usable = max(bal,0)`），返回 `usable` / `overdrawn` 供展示层标注 | `index.html` `walletBudgetCompare` |
| 钱包页第三张卡 / `wallet` / `budget` 命令 | 负可用时标注「可用为负按 0 计」，卡片副标题带透支额；不再报出超过钱包余额的差额 | test14 C19d–g、`m_wallet_neg_gap` |
| 「可用余额(含结转)」预算口径 | **未改**：仍显示原值（负数红字）；钱包余额、付款口径、消费口径、发放/占用/结转均未改 | test14 C19c/C19e |
| 版本显示 | `APP_VERSION` 与 banner / `config` 升到 v0.1.2；版本断言同步 | test7 CH1.10/CH9.9、test10 CB12、test14 H1/H2 |
| 回归装置 | `test14` +4（257）、`mutate-amort` +1（131）、全量 1658 全绿；基线数字与发布说明按新版本记录 | §7.1、§7.2、README v0.1.2 |

### v0.1.1：钱包间转账 —— 只在钱包内部挪钱，预算 / 账本 / 投资口径零改动

| 既有结论 | 本版影响 | 依据 |
| --- | --- | --- |
| `state.wops` 流水结构 | 新增可选字段 `xid`（短 ASCII 配对 id）；旧流水/旧备份无该字段 → 普通流水，零迁移 | test14 I21/I22、`normalizeWallets` |
| 钱包余额口径（存入 − 取出 − 已付支出，截至今天） | **未改**：转账 = 一条 `−` + 一条 `+`，只改各钱包数字，总余额不变 | test14 I1–I3、`walletOpsSum` |
| 付款口径（总价、截至今天）与消费口径 | **未改**：转账流水不进 `state.records`，不产生消费/应投/结转 | test14 C 组、`walletPaidSum` |
| 钱包流水 `walletLedger` | 转账两条流水带 `kind:"xfer"` 标记与对方钱包备注 | test14 I5、`walletLedger` |
| 钱包删除 | 删参与转账的钱包时，对方那半笔同步删除（不留凭空转入） | test14 I23/I24、`walletDel` |
| 双通道对称（H5） | 钱包卡片「转账」按钮回灌 `wallet tr`，与命令行同一校验 / 同一步撤销 | test14 F21–F27、H13 |
| 注释与版本记录 | `index.html` 注释只陈述当前规则；版本演进只写 README 更新记录与 `release-notes/` | `README.md` v0.1.1、HANDOVER §5 |
| 回归装置 | `test14` +33（253）；`test7`/`test10` 版本断言 → v0.1.1；`mutate-amort` +6（130） | §7.1、§7.2 |

### v0.1.0：三页外壳（主页/钱包/设置）+ 多钱包 —— 新增一个"付款账户"维度，预算口径零改动

| 既有结论 | 本版影响 | 依据 |
| --- | --- | --- |
| 数据结构（`{settings, seq, records}`） | **新增 `wallets` / `wops` 与记录字段 `wallet`**，`LS_KEY` / 备份头 / `amount` 语义 / 精度未改 | §1.3、test14 A 组、`normalizeWallets` |
| 预算的发放/占用/结转/可投/资产 | **一律未改**：钱包不参与这些派生，只在 `budget`/钱包页并排对照 | test14 C19c（`availableBalance` 不受钱包影响） |
| 窗口统计唯一入口 `collectWindow` | 钱包"本期支出"**复用它**（不新写筛选/金额口径），因此 `Σ 各钱包本期支出 = 本期消费` | test14 C18/C18b |
| 付款口径 | 新增一类口径：对钱包的扣款 = `recTotal()` **总价**、只算**截至今天**；与"消费口径=每天"严格分开 | test14 C10/C11、§1.6 F13 |
| 双通道对称（H5） | 钱包页/设置页的每个动作都回灌命令；设置页表单**就是**既有弹窗的 DOM 节点（不建第二套） | test14 H13、G3/G31 |
| 统一提交点（H4） | 钱包命令只改 `state`，落盘/刷新仍只经 `commit()`；钱包页在 `refreshAll()` 里跟着刷新 | test14 E21、`save()` 计数未增 |
| 浮层互斥 | 换页会 `closeAllOverlays()`；设置页里的面板不在遮罩层，但主页面板搬回后照旧 | test14 E8/G33 |
| 日期口径 | `cleanDateStr()` 改走 `normDateText()`：`@2027-13-40`/`@2027-02-30` 不再落库（以前下次加载会被当损坏记录丢掉） | README v0.1.0「同版修复·日期校验」、test14 B18 |
| 工具栏入口 | 「配置 ▾」「地点 ▾」两个下拉移除：预算/周期/投资比例/类别余额/地图 Key/地点补填只从「设置」页进入；面板与回填函数原样保留（设置页挂载的就是它们，另保留"以浮层打开"的程序化入口），左上角定位 badge 保留 | §1.1、test6 H5.44–46、test10 CB11.19、test11 P7.1、test8 GEO.63–67 |
| 回归装置 | 新增 `test14.mjs`(220)；`test7`(CH1.10/CH9.9) 与 `test10`(CB12.2/12.4) 版本断言升到 v0.1.0；`test4` 因新增命令/别名 +2 条(127)；合计 1621 / 变异 124 | §7.1、§7.2 |

### v0.0.14：类别余额（信封预算）—— 新增一份"计划"，不碰账本与占用口径

新增 `settings.categoryBudget`（类别 → 已分配金额）、`set category` 子命令、「配置 ▾ → 配置类别余额」弹窗，
以及顶栏/`budget` 的类别预警圆点。**金额口径、`amount` 语义、`LS_KEY`、备份头（`app` / `version:2`）、
精度、13:2 投资比例、`place` 字段与定位链路全部未动**；旧备份没有该字段时由 `normalizeSettings()` 回落 `{}`，零迁移。

| 既有结论 | 影响 |
| --- | --- |
| 预算模型（占用 = 消费 ÷ N） | **不受影响**：类别余额是"钱准备做什么"的计划，不转账、不改 `availableBalance` / `usedUnits` / 结转；`catPool()` 只是把 `当期预算 × N` 再切一刀。弹窗与命令都不写记录 |
| H4（统一提交点） | 沿用：`doSetCategory()` 只改 `settings`，由 `runCommand` 出口 `commitIfDirty()` 落盘+刷新；弹窗保存经 `runCommand("set category …")` 回灌，不直调内部函数 |
| H5（双通道对称） | 弹窗**不新建通道**：整张表拼成**一条** `set category a 400 b 300`（清零项显式 `off`），与命令行同一条解析；因此一次保存只有**一步撤销**（`CB11.13`/`CB5.1`） |
| M1（命令清单单一数据源） | 作为 `set` 的**子用法**登记（`sub:true`），不新增主名/别名 → `COMMAND_NAMES`/别名表/README 命令名清单不变；help、Tab 补全（`set category <类别>` → 已知类别 + `reset`，金额槽 → `off`/常见额度）都从登记表与 `knownCategories()` 派生 |
| F1（横向重复） | 口径只有一套：`catPool()`/`catAllocated()`/`catPoolLeft()`/`catBudgetRows()`/`catAlertList()`；顶栏圆点、`budget` 行、`config` 三行、弹窗、命令表格全部复用，不在任何地方重写"求和/取已用" |
| F13 / 分摊窗口口径 | 已支出走 `collectWindow(p.start,p.end,类别)`（单类别筛选），分摊成本按落在本期的天数计入；`m_cat_ratio_denominator` 守着"别拿总可用余额当分母" |
| 新增结论：**超额只能减不能加** | 已配置合计 > 总可用余额（典型：后来把预算调低）时，`set category` 只接受下调；否则账本会进入"无法收拾"的超额状态。`m_cat_reduce_only` 还原"连下调都拒"必须变红 |
| 新增结论：**未触发预警完全不渲染** | 顶栏/`budget` 只列 `ratio ≥ 最低阈值` 的类别（同一份 `thresholds`），不显示 0%/灰点占位，也不打印"无预警"占位行。`m_cat_alert_filter` / `m_cat_header_dots` 守着 |
| **静默开关只影响警告，不影响口径与合计** | `settings.categoryMute = {类别:true}`（缺省 = 提示）只在 `catAlertList()` 里跳过；`catBudgetRows()` 的数值/排序/占比、总可用余额与已配置合计一概不变。`set category … nowarn` 与弹窗勾选框经**同一条命令**落地；`off`/`reset` 同步删标记，`normalizeSettings()` 只保留"仍配置了额度且值为 true"的项（防止取消分配后残留）。`m_cat_mute_filter` / `m_cat_mute_command` 守着 |
| 新增结论：类别名是用户输入 | 一律 `textContent` 渲染（弹窗顶部 summary 也不拼 HTML）、长度截断到 `CAT_NAME_MAX=60`；`GEO.57` 改为"没有非空 innerHTML 赋值"这条语义断言，比原来的计数更准 |
| 工具栏入口收敛（二）：导出并成下拉 | 「导出 .md」「导出 .txt」合成 `#exportDd`（与「配置 ▾」同构，`data-cmd` 子项仍在菜单里），省一行宽度；`exportDd` 进 `DD_IDS`，浮层互斥/点空白收起自动覆盖。顺带把"点 data-cmd 后手写四个 `closeDd`"改成 `closeAllDd()` —— 否则新加的下拉点完不关、菜单叠在页面上。`CH10.1a–c` 与 `m_export_dd_list` / `m_toolbar_close_hardcoded` 守着 |
| 工具栏入口收敛：去掉「预算进度」按钮 | 周期预算块在 `boot()` 第一屏已由 `showBudget()` 输出，按钮是重复入口；删除后只剩两条路径：**首屏自动** 与 **`budget` 命令**。顺带删掉无元素再触发的 `open-budget` / `open-invest` 两个 `data-cmd` 分支（死分支）。`showBudget()` 的调用点仍只有 `boot()` 与 `doBudget()`，`test2` T31.1–T31.4 守着"首屏有、按钮无、命令在"三件事 |
| 归一化 | `normalizeSettings()` 丢弃 0/负数/非数字/空键/`r2` 后为 0 的项，数组或脏结构回落 `{}`；导入备份与启动加载同一套（`test10` CB9.3–CB9.6） |

### v0.0.13：查找 `search` + 工具栏单一搜索框 —— 只读视图，不碰账本与口径

新增主名 `search`（别名 `find`）与工具栏最右侧一个搜索框。**纯粹是"读视图"**：
不改 `state`、不落盘、不压撤销栈，`amount` / 分摊口径 / `LS_KEY` / 备份头 / 精度 / 13:2 全部未动。

| 既有结论 | 影响 |
| --- | --- |
| H4（统一提交点） | 无影响：`doSearch()` 只读 `state.records` 并输出 DOM；`test9` SR.51 断言查找前后 `records` 与 `undoDepth` 不变。行内 `[标记已投资]` / `✎ 编辑` 仍走既有提交点 |
| H5（双通道对称） | 搜索框**不新建查询通道**：回车把内容拼成 `search …` 回灌 `runCommand()`，与命令行逐字节同输出（SR.63）。解析/匹配/渲染只有一套实现，`m_search_box` 守着"搜索框被改成丢内容的摆设" |
| M1（命令清单单一数据源） | 扩展：`search` / `find` 只登记在 `COMMANDS`，help、别名、补全、README、§1.4 全部派生；`test4` 因新增一个主名 + 一个别名 121 → 123（M1.34 与 M1.9 各 +1） |
| M2（补全语义槽位） | `search` 的条件顺序自由（与 `list` 同策略）：每个槽位都给「`@today`/`@period`/`@month` + 已知类别」；正在输入 `@` 时也只给这三个关键字 |
| F1（横向重复） | **本版重点**：日期条件解析从 `filterByTokens()` 抽成 `dateCondOf()` / `dateKeywordCond()`，`list` 与 `search` 共用；`search` 不再抄一份 `@日期` 判断。`renderRecordRow(r, opts)` 只加可选高亮参数，不复制行渲染 |
| F13 / 分摊窗口口径 | 沿用唯一入口：日期条件用 `recInWindow()`（窗口有交集即命中）、合计用 `sumRange()`（只算落在窗口内的天数）。`m_search_date_window` 还原"只按 `r.date` 命中"必须让 SR.32 变红 |
| 新增结论：金额条件双口径 | **等值**认「每天金额」或「总价」（用户可能照抄行里的 ¥，也可能记得总价）；**比较/区间只按总价** —— 否则年付房租会因"每天 8 元"混进 `<=50` 的小额筛选。`m_search_amort_total` 守这条 |
| 新增结论：查询不做模糊猜测 | 无法识别的 `@…` / `#abc` 进 `bad` 并给黄色提示，不会静默退化成"返回全部"（避免 `list @写错` 那类旧缺陷在查找里复发）；重复的日期/月份条件只取第一个并提示 |
| 渲染安全 | 高亮只拆 `span`、沿用 `textContent`；不引入 `innerHTML`，用户输入（备注/地名/类别）不会被当成 HTML |

### v0.0.12：地点（自动定位 / 手动）—— 新增可选字段 + 首个外部服务

新增记录字段 `place`（行政区地名字符串），新增 `place` 命令、`#地点` 参数、`config set geo|geokey` 与主页「地点 ▾」入口。
**金额口径、`amount` 语义、`LS_KEY`、备份头（`app` / `version:2`）、精度与 13:2 投资比例全部未动**；
旧备份没有 `place` 时由 `normalizeRecords()` 回落空串，零迁移。

| 既有结论 | 影响 |
| --- | --- |
| H4（统一提交点） | **本版重点**：定位是异步的，命令 `mutate → commitIfDirty()` 出口之后结果才回来。回填不在回调里直改 state，而是 `applyAutoPlace()` 走统一提交点 **`commit()`**（落盘 + `refreshAll()`）；首次交付时不经 `mutate`、只压一步撤销。**同版 P0 修复后改为经 `mutate` 压一步撤销**（地点可单独 undo/redo），见本节末尾；`test8` GEO.34/48 + `m_geo_commit` / `m_geo_undo`（已反转）双向守住 |
| H5（双通道对称） | 保持：弹窗两个选项卡的地点输入、`✎ 编辑` 预填/清空、主页模式切换、按 id 补填，全部拼命令回灌 `runCommand`；`GEO_COMMANDS` 与 `submitGeoPlace()` 是同一条命令路径，`m_geo_toolbar` 防止绕过 |
| M1（命令清单单一数据源） | 扩展：新增主名 `place` / 别名 `where` 只登记在 `COMMANDS`，help / 别名 / 补全 / README / §1.4 由测试双向校验；`test4` 因两个新名字从 101 → 103 |
| M2（补全语义槽位） | `#地点` 与 `@日期` 一样位置无关、不占槽位；`tokenize()` 保留引号前的 `#` 前缀（`#"..."` 与 `"#..."` 两种写法都合法），纯引号开头的旧行为不变 |
| F1 / F12（横向重复 / 死代码） | 地名归一只有 `normalizePlace()` 一份，五处对称保留（`makeRecord` / `normalizeRecords` / `doUpdate` / `renderRecordRow` / `buildReportText`）；参数拆分收口到 `splitRecordArgs()` |
| 安全 / XSS | 外部 API 返回的地名只用 `line()` / `addSeg()` 的 `textContent` 渲染；`innerHTML` 仍恰好 4 处且都是清空；地名先清洗控制字符并截断 60 字 |
| 新增结论：合规与隐私 | 只接**腾讯地图 JSAPI GL**（`TMap.service.Geocoder`），不手写 `fetch`、不接非合规地图源；SDK 按需加载且 URL 只带用户自填 Key，代码仅有显式占位符；`echoCommand()` / `config` 对 Key 打码。**坐标只在内存里，不写记录/备份/导出**，落盘的只有省/市/区字符串；`m_geo_coords` / `m_geo_fetch` / `m_geo_key` 是对应的变异护栏 |
| 新增结论：失败降级 | 无 `navigator.geolocation`（含离线测试环境）、拒绝授权、超时、无 Key、SDK 加载失败、空地址、记录已删/已手填 —— 一律静默跳过，不阻断记账；只有 `add` 触发，`amort` 永不自动定位（`m_geo_amort` 守着） |
| 首个外部依赖 | 应用从"零网络请求"变成"可选的一次 SDK 加载 + 一次逆地理编码"；默认 `geoMode:"auto"` 但 `geoKey:""`，未配置时不会发起任何网络请求，离线单文件定位不变 |

**同版 P0 修复（2026-11-09，未升版本号）**：按 `HANDOVER.md` §6A 的审查结论修掉 8 条 P0，
**数据结构 / `LS_KEY` / 备份头 / 精度 / 13:2 全部未动**，老备份零迁移。

| 既有结论 | 影响 |
| --- | --- |
| M2 / `splitRecordArgs()` | 备注首字符为 `#`/`@` 时由 `quoteNote()` 前置 `\` 转义，拆分后由 `unescapeArg()` 统一还原；`findDateToken()` 只取**第一个** `@日期`，其余 `@…` 保留为备注。地点与备注不再互换、备注不再被吞 |
| H4 / 异步回填 | `startAutoPlace()` 改传**记录对象**，`applyAutoPlace()` 用 `state.records.includes(rec)` 做身份校验（undo/导入/删除都会换掉对象引用），并复查 `geoMode`/`geoKey`；回填经 `mutate` 再 `commit()`。**自动填地点现在是独立可撤销的一步**，不受无关 undo 静默清掉 |
| M3（数字解析多入口） | 金额类设置新增唯一入口 `parseAmount()`（有限、>0、`r2` 后仍 >0），覆盖 `config set budget` / `set budget` / `budget set` / `budget default` / `set daily` 与 `normalizeSettings()` 的备份归一化；M3 其余部分仍未修 |
| 分摊口径（§2.5 / F13） | 预览与 `makeRecord()` 共用「记录总价 `r2(total)`」算应投；逐日累计 `r2(daily×days)` 单独标为消费口径。恒等式不变，但预览不再把两者混成一个「合计」 |
| `config set` 与 `set` 一致性 | `ratio`/`share`/`consume` 统一按消费占比解释（只有 `invest`/`investment` 按投资比例），消除 `config set ratio 0.85 → 99.15%` 的重算历史应投缺陷 |
| 护栏 | 共新增 31 条断言（`test4` +8 / `test5` +1 / `test7` +9 浮层互斥 / `test8` +13），全量 **871 PASS / 0 FAIL**；变异脚本 42 → **51 组**（7 组 P0 + 2 组浮层互斥；"m_geo_undo" 反转、3 组锚点同步），**全部被抓住** |
| 浮层互斥（用户反馈） | 新增 `DD_IDS`/`MODAL_IDS` 单一清单 + `closeAllOverlays()` / `openOverlay()` / `closeAllDd()`；`toggleDd()` 打开前先关其它浮层，六个弹窗入口统一走 `openOverlay()` → 全局同时最多一个 `open`；二次点击仍能关自己、点空白仍收起下拉 |

**同版迭代 · 启动预热重构 + 左上角 Canvas 定位（2026-11-09，用户反馈）**：用户实测「定位晚于数据落盘」，
要求「每次打开后自动申请一次定位」并在左上角显示区名。这次是**整条链路重排**，不是给异步回填打补丁：

| 既有结论 | 影响 |
| --- | --- |
| H4（统一提交点） | `applyAutoPlace()` / `startAutoPlace()` **整体删除**。`boot()` 调 `primeGeoLocation()` 只申请一次；结果只写内存 `geoCache` + 独立键 `budget_term_geo_v1` + 左上角 badge，**异步链路不再触碰 `state.records`、不再调 `commit()`**。`doAdd` 同步 `rec.place = currentGeoPlace()`，随命令 `mutate → commitIfDirty()` 一次落盘。一次记账仍只压一步撤销 |
| 根因消除 | 原 P0「对象引用校验 / 地点独立一步撤销 / 迟到结果丢弃」防的缺陷不再可能发生：没有延迟写入就没有串号、被 undo 吞掉、期间切模式污染。相关断言改写为预热模型下的撤销 / 配置变更 / 导入行为 |
| H5（双通道） | 不变；新增「点左上角图标重定位」`primeGeoLocation(true)`，切模式 / 填 Key 也各补一次，记账时零定位请求 |
| 新增结论：左上角 badge | `renderGeoBadge()` 由 `refreshHeader()` 清空后第一个 append（不占 `#statusbar .stat` 索引）；`drawGeoIcon()` 用 **Canvas 2D** 画准星（圆环 + 四向直角刻线 + 方形中心点，16×16 @2x，状态色取 `COLOR.*`），**不用 Emoji / 外部图片**；文字只显示 `district`（`districtFromAddressComponent()` / `districtOf()` 兜底）。`getContext` 不可用静默降级 |
| 新增结论：跨会话缓存 | 地名（非坐标）存独立 localStorage 键，不进账本 / 备份 / 撤销栈；下次打开瞬间显示，首笔即可同步带地名。`config set geo manual` / `geokey off` 清缓存 |
| 护栏 | `test8.mjs` 95 → **120 条**，`app.mjs` 支持 `seedStorage` 注入 Key 让 boot 预热真实跑起来；`mutate-amort.mjs` 51 → **55 组**（13 组地点护栏随模型重写，4 组漂移锚点修复）。全量 **896 全绿**，变异全被抓住 |

**同版修复 · P1（2026-11-09，按 `HANDOVER.md` §6A.2）**：6 条 P1 全修；**领域模型、存储字段、精度与 13:2 全部未动**。

| 既有结论 | 影响 |
| --- | --- |
| A2 / F1（横向重复） | 三处"同一个语义写两遍"被收口：Key 校验 → `normalizeGeoKey()`（命令写入 / 备份重启共用）；类别来源 → `knownCategories()`（datalist / 补全 / 提示 / 配色共用）；`place` 参数 → 复用 `splitRecordArgs()`（与 `add`/`amort`/`update` 同口径） |
| **H3（分类三个真相来源）** | ✅ **已修**（从 P3 债务清单移出）：`validateCategory()` 不再写全局 `PREDEFINED`，消除命令失败时不受 `undo`/落盘约束的副作用；`restoreFromText → commit → refreshAll → refreshCatlist` 让导入备份后自定义类别不再丢；`customCatColor()` 按已知自定义类别排序索引从独立色板取色，解决 B-15「相邻同色无分界」 |
| B6 / B7（静默忽略输入 / 假成功） | 定位/SDK/逆地理编码失败不再 `.catch(()=>{})` 全吞：`geoErrorText()`/`geoWarnOnce()` 按原因一次性提示 + `console.warn` + badge `title`；SDK `onload` 缺 Geocoder / `onerror` / 超时 / 宿主缺失都清缓存可重试；脏 Key 当场拒绝而非静默存下 |
| A8 / F7（两条路径不一致） | `config set geokey` 与 `normalizeSettings()` 同规则；弹窗回灌 `quote()` / `quoteNote()` 与命令行同通道；换 Key 调 `resetTMapSDK()` 使 UI 状态与 SDK 实例一致（旧实现改 Key 仍复用旧 Key 的 SDK） |
| H1（颜色双轨） | 新增 `CUSTOM_CAT_PALETTE` 8 个 hex **只出现在色板常量里**（`test3` C6 计数 15→23），`catColor()` 仍只从调色板取色；图表区没有散落的颜色字面量 |
| 护栏 | `test3` 114→**123**、`test8` 120→**163**；`run-all.mjs` 基线 896→**948**；`mutate-amort.mjs` 55→**69**（P1 新增 14 组，全部被抓住）。顺带同步 4 条随「行内 Canvas 图标 / 导出 `地点:` 文字降级」漂移的旧断言（GEO.58/62b/79/80） |

**同版修复 · P2（2026-11-09，按 `HANDOVER.md` §6A.3）**：5 条 P2 全修（B-16～B-20）；**领域模型、存储字段、精度与 13:2 全部未动**。

| 既有结论 | 影响 |
| --- | --- |
| F9（静默失败路径） | 全面可观测：`save()` 每次失败都 `console.warn`；`restoreFromText()` 重复导入不再误提示「可 undo」；`config set budget` 非法第四 token 报错；自动写盘失败回落 `autosaveOn` 并同步 UI |
| A3 / §3.11（持久化） | `commit()` 感知 `save()` 失败并返回 false，持久化成败有明确契约；自动写盘由永不报错改为可降级且留痕 |
| M2（输入转义） | 新增 `escapeMd()`（`\\`、`` ` ``、`**`、`#`、`|` 等 11 个字符），`buildReportText()` 逐笔行补 `created` 字段，与记录字段对齐；`normalizeRecords()` 对 `note` 与 `place` 同一清洗纪律 |
| M1（help/补全） | `configUsage()` 补 `consume|ratio|share` 子名行；`argCandidates()` 为 `config` 各子命令的合法值提供候选，与 `doConfig` 的真实语义同口径 |
| 护栏 | `test.mjs` 138→**152**、`test4.mjs` 111→**121**、`test5.mjs` 93→**92**（断言改写）、`app.mjs` 暴露 `save()` 与 `autosaveOn`；`run-all.mjs` 基线 948→**971**；`mutate-amort.mjs` 69→**77**（P2 新增 8 组，全部被抓住） |

### v0.0.11：输出层视觉统一 —— 只动渲染，不动口径

把 `budget` / `forecast` / `assets` / `config` / `list` / `summary` / `chart` / `report` 的**输出渲染**统一到五类图形块
（`sectionHead` / `ratioBar` / `stackBar` / `catRows` / `miniBars`）。**没有任何计算、存储或命令语义变更**。

| 既有结论 | 影响 |
| --- | --- |
| H1（颜色双轨）/ H2（多套表格） | 未回退：新图形块的颜色全部取自 `COLOR.*` / `LEVEL_COLOR` / `catColor()`，图表区仍无 hex 字面量（`test7` CH8.3 守着）；表格仍只走 `kvRow()`，`padEnd(2x)` 仍是 2 处行内对齐 |
| F1（横向重复）/ F12（死代码漂移） | **本版重点**：标题渲染从"图表一份、命令各写一份"收口到 `sectionHead()`（`chartHead()` 降级为别名）；`sparkline()`（字符曲线）被 `miniBars()` 取代后删除，不留死代码（`test3` D 段仍在扫） |
| F13 / §3.8（一个数字两套口径） | 未触碰：所有金额仍来自 `collectWindow()` / `periodSnapshot()` / `forecastData()`，本轮**只读不重算**；`test.mjs` 的 T29 口径断言全绿 |
| M1 / M2（命令与补全漂移） | 未改命令、别名、槽位与补全（`test4` / `test5` 全绿） |
| H4（唯一提交点）/ H5（双通道对称） | 未回退：新图形块只 append 到 `#term`，不改 `state`、不调 `save()` / `refreshHeader()` |
| M5（`data-cmd` 混装）/ H3（类别真相来源） | 状态不变（本轮不碰工具栏与类别登记） |
| 视觉一致性（新增结论） | 比例类信息**只有一种画法**（`ratioBar` / `stackBar`），不再出现 `█░` 字符条；`test3` §8 的 V9–V12 断言四条命令确实产出对应图形块且输出无 `█░` |
| 进度条形状/配色（同版迭代） | 全部进度条改**直角方形 + 双色分段**（已用=语义色实心、剩余=同色 16% 实色，无点阵/斜纹）；顶部栏「发放进度」与终端共用 `hbarTrack()`（`progressBar()` 只再算等级色与百分比）。`test3` §9 的 V13–V18 守住形状、分色、顶部栏与"只有一份实现" |
| 饼图闭合（同版修复） | `renderPieChart()` 不再向 `conic-gradient` 插 `transparent` 停靠点（那等于挖掉 0.5% 的扇形，相邻同色时看着就是"少了一块"）；切片严格 `from→to` 首尾相接、最后一片收敛到 100%。`test7` CH4.19 逐停靠点校验"无透明漏洞 + 0%→100% 连续"，`m_chart_pie_gap` 证明护栏有效 |


### v0.0.10：图表总结（`chart`）+ 合并入口（`report`）——本版新增，未改写既有结论

新增"日 / 周 / 周期 / 自然月 → 柱状图 + 饼图 + 自动分析与建议"能力，并在**同一版本内**把工具栏四个总结入口合并成
「总结与图表 ▾」（先复用消费列表的范围选择/手动输日期，再一次输出总结 + 两张图 + 分析）。**纯派生、零状态变更**：

| 既有结论 | 影响 |
| --- | --- |
| H1（颜色双轨）/ H2（4 套表格） | 未回退：图形配色全走 `COLOR.*` / `catColor()`（字面 hex 仍 15 个），文本明细全走 `kvRow()`（`padEnd(2x)` 仍 2 处行内对齐） |
| M1 / M2（命令清单与补全槽位漂移） | `chart` / `report` 各只登记一次（`COMMANDS` + 3 别名 + 2 子用法），`dispatch` / `help` / 补全 / README / §1.4 由 `test4.mjs` 双向守着；补全按语义槽位给同一组候选 |
| H4（唯一提交点）/ H5（双通道对称） | 未回退：`chart` / `report` 都不改 `state`，不调 `save()` / `refreshHeader()`；范围下拉项都拼完整命令回灌 `runCommand()`；`innerHTML` 仍 4 处且都是清空 |
| F13 / §3.8（一个数字两套口径） | **本版重点**：窗口解析抽成 `resolveWindow()` 供 `summary` / `chart` / `report` 共用；每个柱桶单独走 `collectWindow(桶起,桶止,类别)`，`test7.mjs` 把"桶合计 == 窗口总消费"写成恒等式断言；8 组新变异体（含把桶金额改回按 `r.date` 求和）全部被抓住 |
| F1（横向重复）/ F12（死代码漂移） | 合并迭代的重点：四个固定命令按钮 + 图表下拉删净，范围选择统一到 `data-range` + `onRangeMenuItem(kind,target)` + `RANGE_COMMANDS`；绘图统一到 `renderChartBody()`（`chart` / `report` 共用）；同一个 `#dateModal` 用 `dateModalTarget` 决定拼 `list` / `report`，没有第二份日期归一化或预览逻辑 |
| M5（工具栏 `data-cmd` 混装） | **略有改善**：新增范围项都走 `data-range` 而非 `data-cmd`，命令与伪动作进一步分开；但历史按钮未整体重构，M5 仍标记未修 |
| 输出重复（同版迭代） | `report` 的「预算总结」用 `compact` 跳过旧版「类别·X」行与迷你条（类别只由饼图图例呈现），分析用 `skipCore` 跳过总消费/日均/分摊占比；顺序固定为 预算总结 → 柱状图 → 饼图 → 数据明细 → 分析 → 结论。`test7` 用"出现次数 = 1"与 `indexOf` 顺序断言守住，`m_report_dup` 变异体证明护栏有效 |
| 预算对比口径（F13 变体） | 进行中的窗口原来用 `win.total`（含未来日期分摊）÷ 已过天数，使用率会虚高；本版抽 `spentUpToToday(win)` 统一"截至今天"的消费额，`report` 的日均/占用/结论改用它（`summary` 单命令保持原口径，T29.22 仍在守） |
| 术语 / 领域口径 | 新增一对**显式标注**的口径：柱高与饼图 = 消费口径，预算使用率 = 预算口径（消费 ÷ N = 占用），输出文案里写明换算；未改 `amount` 语义、`r2`/`r6`、13:2 拆池、存储格式 |
| 技术债 | 除上行的 M5 略有改善外，H3（类别 3 个真相来源）/ M3 / M4 / M6 / M7 / M8 状态全部不变 |

> §10.0 v0.0.9（合并 H4 + H5：统一提交点 + 双通道对称）、§10.1 v0.09-rev.1（H5 双通道对称 + 弹窗 edit 分支）、
> §10.2 v0.0.8（起始日期精确到日）、§10.3 v0.0.7（窗口口径修复）、§10.4 v0.0.6（分摊成本引入）。

### 10.0 v0.0.9：合并 H4（统一提交点）+ H5（双通道对称）

本次把两条并行修订线合到一起：`v0.09-rev.1` 的 H5（双通道补齐）与 `v0.09-rev.2` 的 H4（"改数据 → 落盘 → 刷新"收口到唯一提交点）。
两条线此前互不冲突（改的是不同区域），合并后唯一的交叉点是"全额投资的执行体"与"列表行渲染"——也是本版需要重新缝合的地方。

| 条目 | 影响 | 说明 |
| --- | --- | --- |
| **H4（缺统一提交点）** | ✅ **已修（P0）** | 命令函数不再自己 `save()`/`refreshHeader()`；`runCommand` 出口 `commitIfDirty()` 是命令路径唯一的落盘 + 刷新点。`save()` 从 25 处降到 2 处（`loadState` 启动 + `commit`），`refreshHeader()` 从 23 处降到 1 处（`refreshAll`） |
| **F10（无单一提交点）** | 🟢 **根除** | 与 H4 同一件事；新增命令只需改 `state`，出口自动落盘 + 刷新，"漏刷新"这一类缺陷不再可能由新命令引入 |
| **H5（双通道不对称）** | ✅ **已修** | 详见 §10.1：`pay full [mm\|idx]` 补上全额投资的命令通道；工具栏补 `config` 按钮；`openEdit` 接活弹窗 edit 分支 |
| **A2 / F1（横向重复）** | 🟢 **净减少** | 合并时把"全额投资的执行体"统一为 `investFullRun()`：命令与按钮共用同一份"执行 + 播报"，按钮回灌 `pay full`，不再是第二条路径 |
| **H3（分类三个真相来源）** | 🟡 **部分提前受益** | `refreshAll()` 内含 `refreshCatlist()`，因此"导入备份后自定义类别不进下拉"在**导入路径上顺带修好**（`restoreFromText` 走 `commit()`）；H3 的另两个来源仍未收敛，H3 保持未修 |
| **A6（改数据必须落盘并刷新）** | 🟢 **强化** | A6 从"每处自己记得调两个函数"升级为"出口保证"，约定更难破坏；配方见 HANDOVER §3 |
| **A8 / F7、M3、L4** | ⬜ 未变 | 归一化、解析入口、字段读写关系均未动 |
| **护栏** | 🟢 全绿 | 全量 **498 条断言**（`node tests/run-all.mjs`）全绿；变异脚本扩到 **19 组**，新增 4 组 H4 变异（`m_commit_exit` / `m_commit_refresh` / `m_commit_save` / `m_investfull_commit`）分别验证"出口提交 / 落盘 / 刷新 / 程序化入口"四个半边确实被守住（见 §7.4） |

**合并点（本版真正新增的工作）**：`investFullRun(kind)` 是全额投资的唯一执行体，只改 `state`、不落盘不刷新；
命令路径由 `runCommand` 出口的 `commitIfDirty()` 提交，程序化入口 `doInvestFull(kind)` 自己 `mutate` 后 `commitIfDirty()` ——
既保持"一次全额投资在撤销栈只压一步"，又不破坏 H4 的唯一提交点。

**给下一版的建议**：**P3 · H3**（分类真相来源收敛）+ **L6**（仓库规范），其次 **P4 · M3/M4**（解析入口与弹窗 ID 规范）。
H4 这条 P0 已完成，实施顺序表（§6）里 P0 之后的项可整体前移。

### 10.1 v0.09-rev.1：修掉 H5（双通道对称 + 弹窗 edit 分支）

本次是**通道补齐**（不加字段、不改口径、不动存储）：把审查项 H5 的三种不对称一次做完，
并用新套件 `test6.mjs` 把"两条通道能力等价"固化成断言。

| 条目 | 影响 | 说明 |
| --- | --- | --- |
| **H5（双通道不对称）** | ✅ **已修** | `pay full [mm\|idx]` 补上全额投资的命令通道；工具栏补 `config` 按钮；`openEdit` 接活弹窗 edit 分支。三条通道从此等价 |
| **A2 / F1（横向重复）** | 🟢 **净减少** | "全额投资的执行体"抽成 `investFullRun`，命令与按钮共用，按钮回灌 `pay full`（不再是第二条路径） |
| **H4（缺统一提交点）** | ✅ **已修** | 同一版由 §10.0 的 H4 收口完成（`commit()` / `commitIfDirty()`），此处不再是"局部改善" |
| **F12（死代码漂移）** | 🟢 **净减少** | `submitModal` 里长期不可达的 edit 分支现在有真实入口（列表行 ✎ 编辑），`test6` 守着它可达 |
| **B7（假成功）** | 🟢 沿用既有护栏 | 编辑按钮对"悬空行"（undo/del 之后）同样先判 `alive()`，失效行不可编辑 |
| **B3 / B4（兼容底线）** | 🟢 未触碰 | 不改 `LS_KEY`/备份头/字段名/`amount` 语义/精度/13:2；`pay full` 是纯加法 |

**给下一版的建议（v0.09-rev.1 时点）**：~~**P0 · H4**（统一 commit 出口）~~ —— **已在同一版（v0.0.9）完成**。

### 10.2 v0.0.8：分摊起始日期精确到日

本次是**UI 采集精度**的修补（不改数据结构、不加命令、不改派生口径），
但它同样是"同一个东西两处各写一遍"的老毛病：

| 条目 | 影响 | 说明 |
| --- | --- | --- |
| **A2 / F1（横向重复）** | 🟢 **净减少** | 修复前"月 → 日期"的拼接写在**两处**（`updateAmortHint` 预览里一次、`submitAmort` 提交里一次），都是 `month+"-01"`。修复后抽成**唯一解析入口** `amortPickDate()`，预览与提交共用 —— 这类"两处各拼一次"正是"预览说 A、提交成 B"的温床 |
| **B6 / B7（静默忽略输入 / 假成功）** | 🔴 **v0.0.6 埋的雷，本版拆掉** | 日期填了非法的 `2027-08` 时，老代码**静默**回落到"本月 1 号"（`submitAmort` 里 `: todayYMD()` 兜底），用户完全看不出被改过。现在解析失败 → 黄色提示 + 中止提交 + 弹窗不关（`M2.70b/c` 守着） |
| **M4（弹窗 ID/控件规范）** | 🟡 未变 | 仍用 `fa_*` 前缀；本版只是把 `type="month"` 换成 `type="date"`，没有引入第 4 套命名 |
| **H5（双通道对称）** | 🟢 更对称了 | 命令行 `amort … @YYYY-MM-DD` **本来就精确到日**；本版把 UI 通道补到同一精度，"命令行能做的按钮也能做"这一条恢复成立 |
| **A8 / F7（两条路径不一致）** | 🟢 未受影响 | 未动存储：`date` 一直是 `YYYY-MM-DD`，老记录/老备份/`localStorage` 全部不变，无需迁移 |
| **F4（测试随日历漂移）** | 🟢 守住 | 新增断言全部用冻结时钟（`loadApp` 默认 `2027-08-30`）；探针页 `gen-amort.mjs` 用固定日期 `2027-08-17`，不取真实当天 |

**给下一版的建议（v0.0.8 时点）**：~~**P0 · H4**（统一 commit 出口）~~ —— **已在 v0.09-rev.2 完成**。
本版再次印证同一条规律：**同一个语义只要写两遍，迟早会漂移**（这次漂的是"起始日期"）。

### 10.3 v0.0.7 变更对既有结论的影响

> 见下方 §10.3（v0.0.6 的结论）与本节：v0.0.7 是**纯派生口径修复**，
> 但它落在**共享统计抽象**上 —— `periodSnapshot` / `todaySnapshot` / `totalCharge` /
> `collectWindow` / `doList` 全部换成
> `recWindow()`/`recDaysInRange()`/`recInWindow()`/`recAmountInRange()`/`sumRange()` 这一套。

| 条目 | 影响 | 说明 |
| --- | --- | --- |
| **F13（一个数字两套口径）** | 🔴 **v0.0.6 埋下的真缺陷，v0.0.7 收口** | v0.0.6 只把"消费=每天"做进了 `amount`，**没有**做"窗口内的天数"：五处统计各自写 `filter(r.date…).reduce(r.amount)`，于是那笔钱除记账当天外全部消失。修复把"窗口内天数"变成**唯一入口**并从五处复用 |
| **A2 / F1（横向重复）** | 🟢 **净减少** | 修复前：5 处各写一遍"按日期求和"（三套 `reduce(s+r.amount)` + 两套行筛选）。修复后：`collectWindow` 是唯一窗口统计，`periodSnapshot` 也改为复用它；`investTotalsOf` 收掉 3 处应投/已投 `reduce` |
| **F12（死代码漂移）** | 🟢 已检查 + 顺手删了一个 | 收口窗口统计后 `inRange()` 失去调用点，已删除并加进 `app.mjs` 的 `deadSyms()`（`test3` D1 从此会抓住它被加回来） |
| **F14（变异没红 ≠ 护栏不行）** | 🟢 照做 | 新增两组变异分别打"金额求和"与"行筛选"两个**不同**的点，必须各自变红（实测 9 条 / 3 条） |
| **A8 / F7、H4、M3、L4** | ⬜ 未变（**H4 已在 v0.09-rev.2 修**） | 归一化、写盘出口、解析入口、字段读写关系均未动 |

### 10.4 v0.0.6 变更对既有结论的影响（保留）

本次是**加功能**（分摊成本 `amort` + 「记一笔」双选项卡），没有横向重构，因此 21 条的状态不变。
但新代码与既有 21 条有交叉，逐条说明：

| 条目 | 影响 | 说明 |
| --- | --- | --- |
| **A2 / F1（横向重复）** | 🟢 **未新增重复** | 新代码新加了两个单一数据源：`recDays()`/`recTotal()`/`recAmortized()`（分摊记录的唯一读取入口）与 `setModalTab()`/`updateAmortHint()`（选项卡切换/预览的唯一入口）。全文件没有第二处 `r.amortDays||1` 这种兜底写法 |
| **A3 / F2（命令登记表漂移）** | 🟢 护栏已抓住一次 | 新增 `amort` 时先漏了 README 行，`test4.mjs` M1.34 **立刻变红** —— 登记表机制按设计生效（这正是 M1 修复想要的效果） |
| **A8 / F7（两条路径不一致）** | 🟢 已加护栏 | `normalizeRecords()` 是唯一归一化入口；实测**同一份旧备份（153 条）在 v0.0.5 与 v0.0.6 下的归一化结果逐字段字节一致**（纯加法，无迁移） |
| **H3（分类三个真相来源）** | ⬜ 未变 | 分摊成本复用 `validateCategory()`，因此**继承**了同一个缺陷（自定义类别刷新后不在 datalist）。没有恶化，也没有修 |
| **H4（缺统一提交点）** | ⬜ 未变（**v0.09-rev.2 已修**） | `doAmort()` 照现有约定自己调 `save()` + `refreshHeader()`（`save()` 25 处 / `refreshHeader()` 23 处）。**新命令没有让它变好，也没有让它变坏** —— 但这是"再多一处需要收口的点"，P0 的收益随功能增加而上升。收口后：命令只改 `state`，出口 `commitIfDirty()` 统一落盘 + 刷新；`save()`/`refreshHeader()` 分别 25→2、23→1 |
| **H5（双通道不对称 / 死分支）** | 🟡 **部分缓解** | 新增功能**两条通道都做了**（`amort` 命令 ↔ 分摊选项卡，弹窗也拼串回灌 `runCommand`），没有制造新的不对称；但 `open-add` 的 edit 分支仍是死代码，本次未做编辑入口 |
| **M3（数字解析 4 套）** | ⚠ **+1 入口** | 新增 `parseDaysToken()`（天数/`12月`/`12m`），成为第 5 个解析入口。它只解析"天数"这一种语义、边界集中（`AMORT_MIN_DAYS`~`AMORT_MAX_DAYS`），未与金额解析混用；但 P4 做 M3 收敛时应把它**一起纳入**（建议 `parseDays()`） |
| **M4（弹窗 ID 命名 3 套）** | ⚠ **+1 套** | 新增字段用 `f_amt/f_cat/f_date/f_note` 的 `fa_*` 前缀（`fa_total`/`fa_days`/`fa_cat`/`fa_date`/`fa_note`）+ `.mtabs/.mpanel` 类。与既有三套并存，属于**已知变体**；P4 统一弹窗规范时应合并到 `#<name>Modal` + `.mbtns button.primary` 体系 |
| **M5（工具栏 `data-cmd` 混装）** | ⬜ 未变 | 「+ 记一笔」仍是 `open-add` 伪动作，未拆 `data-action` |
| **M6（catch 策略不统一）** | ✅ v0.2.1 已收口 | `amort` 当年没有新增 `catch`；收口后全文件 35 处 try/catch 全部标了 E1/E2/E3 |
| **L4（`created` 只写不读）** | 🟢 **未重演** | 新增的 `amortDays`/`amortTotal` 都有明确读取点（`recDays`/`recTotal` → 列表行、报告、`update`、`recalc`），并写了"新字段必须有读取点"的配方（HANDOVER §3.4） |
| **F13（一个数字两套口径）** | 🆕 **新失败模式** | 分摊成本让"消费=每天 / 投资=总价"这两个口径共存。**先写恒等式再写代码**（`Σ(每天÷N占比) ＝ 总价÷N占比`），并把它变成断言 T28.6 —— 这是本轮唯一真正的新风险面，已用断言封住 |
| **F14（变异没红 ≠ 护栏不行）** | 🆕 经验 | `m_amort_bounds` 第一次没红，因为被**另一条**护栏（每天不足 ¥0.01）顺手拦住；补"上限 3650 放行 / 99999 拒绝"后才真正守住 |

**给下一版的建议（v0.0.6 时点）**：~~**P0 · H4**（统一 commit 出口）~~ —— **已在 v0.09-rev.2 完成**。理由在 v0.0.6 反而更强：
新增 `amort` 又添了一处 `save()`/`refreshHeader()` 手工调用点 —— 功能越多，H4 的收益越大、成本越高。
