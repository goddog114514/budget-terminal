# tests/ —— BUDGET::TERM 无头回归装置

本目录是 `index.html` 的**自动化回归护栏**。装置原先散落在 `%TEMP%\bt-harness\`（临时目录随时会被清理），
现按 `HANDOVER.md` §1.3 移入仓库，并把 7 处硬编码绝对路径改为**相对仓库定位**：
换目录、换机器、换盘符都能直接跑。

**装置不属于应用本体**：`index.html` 仍是单文件、零依赖、无构建（`HANDOVER.md` §2.1 的形态约束不受影响）。

## 怎么跑

**按 `HANDOVER.md` §5.3 的两档政策**：日常小更新只跑**本次改动相关的套件**；
发版、或改动落在共享抽象/存储/领域口径上时才跑全量。

```powershell
# 全量（发版 / 跨模块改动）: 顺序跑全部套件, 汇总断言数并对照交付闸门基线
node tests/run-all.mjs

# 日常小更新: 只跑相关的那一个（同样满足低档闸门）
node tests/test5.mjs

# 变异测试: 只在你新增/改动护栏后重跑（184 组: 分摊成本 / H5 / H4 / 图表 / 合并入口 / 统一视觉 / 地点 13 / P0 / 浮层互斥 / P1 14 / P2 8 / 查找 6 / 预算行口径 5 / 类别余额 15（含静默开关 2）/ 导出下拉 2 / 周期设置 4 / 经常性支出 4 / 持久化容量 3 / 钱包·三页 8 + 转账 6 + 负可用差值 1 + 仅记账模式 6 + v0.2.0 8 + v0.2.0 配色主题·趋势线 10 + v0.2.1 6 + v0.2.2 遗留项 5 + v0.2.3 类别候选菜单 5 + v0.2.3 周期编号 8, 明细见 mutate-amort.mjs 的 MUTANTS, 必须全部被抓住）
node tests/mutate-amort.mjs

# 真实浏览器冒烟(可重跑; 本机有 Edge/Chrome 时用, file://, 1400 + 520 两档, 44 条断言)
node tests/browser-smoke.mjs
```

`run-all.mjs` 会在任一套件失败、**或断言数与 `run-all.mjs` 顶部 `SUITES` 基线不符**时以非 0 退出 ——
后者用来抓"护栏被悄悄删掉/改期望值"（失败模式 F4/B10）。增删断言后请同步更新 `run-all.mjs` 顶部的基线表。

> **`gen-window.mjs` 为什么要自己冻结时钟**：浏览器里 `todayYMD()` 取的是**真实当天**，
> 而断言场景（如"8/30 记的年付房租在 8/31 也要计入"）必须落在固定日期上。
> 它在应用脚本**之前**插了一段 `Date` 桩（`window.Date = Fake`）把时钟钉在 `2027-08-30`，
> 与 `tests/app.mjs` 的 `loadApp({now})` 同一思路 —— 否则"换一天跑，结果就变"（F4）。

> 注意：**单跑一个套件时没有"断言数 vs 基线"这道检查**，所以"护栏被悄悄删掉"只会在全量跑时暴露 ——
> 这就是把全量留给发版的代价，也是 §5.3 判定表里"动共享抽象算跨模块"的原因。

| 套件 | 断言 | 覆盖 |
| --- | --- | --- |
| `test.mjs` | 152 | 账本/周期/结转/投资池/导入导出/持久化/撤销重做 + **分摊成本 `amort`（T28）** + **分摊窗口口径（T29）** + **P2**（导入提示 / 持久化诊断 / 导出转义） |
| `test2.mjs` | 59 | 端到端命令流/弹窗/备份数据冒烟/阈值与红黄绿圆点 |
| `test3.mjs` | 128 | P1 护栏：颜色令牌一致、`kvRow`、自适应列宽、死代码已删、响应式 CSS + v0.0.11 统一视觉组件 + v0.0.12 自定义类别独立色板（C9/C10） |
| `test4.mjs` | 128 | M1 护栏：`COMMANDS` ↔ `dispatch` ↔ `help` ↔ 补全 ↔ README ↔ 架构文件 §1.4 命令表（v0.0.13 起含 `search`/`find`） + P0 `config`/`set` 比例与金额边界（M1.53–60） + **P2** `config` 第四 token/help 与补全暴露 |
| `test5.mjs` | 92 | M2 护栏：语义槽位、`@日期` 位置无关、ghost 预览 + `amort` 补全与双选项卡（含起始日精确到日）+ P0 分摊预览口径（`config` 不再整体返回空） |
| `test6.mjs` | 59 | **H5 护栏**：双通道对称（`pay full` 命令 / `config` 按钮 / 弹窗 edit 分支可达、提交走 `update`、失效行不可编辑）+ 程序化入口统一提交 |
| `test7.mjs` | 241 | **v0.0.10 图表总结 + 合并入口 `report`**：四窗口 / 三图型 / 桶金额恒等式 / 分摊口径 / 预算口径 / 分析与结论 / 空数据 / 双通道 / 日期弹窗复用 / 规范自检 + 同版浮层互斥（CH10.1–10.9）+ **v0.0.13 预算行按窗口覆盖的各期合计**（CH11.1–11.32） |
| `test8.mjs` | 163 | **v0.0.12 地点**：字段归一化与备份往返 / `place` 命令与 `#地点` / 弹窗双通道 / 启动预热一次 / 记账同步写入 / 左上角 Canvas 准星 / 缓存与撤销 / GCJ-02 / 合规源码断言 / Key 打码 + P0 备注转义 + **P1**（Key 归一化 / SDK 运行时分支与重试 / 失败诊断 / 类别真相来源 / place 参数，P1.1–P1.43） |
| `test9.mjs` | 73 | **v0.0.13 查找 `search`**：关键词（类别/备注/地点 任一）/ `#编号` / 金额（等值、`>100`、`100-200`、分摊按总价）/ 日期窗口（分摊中间天）/ 多条件 AND / 非法条件 / 无结果 / 合计口径 / 结果行与 `list` 同构 / 行内按钮 / 工具栏搜索框双通道 / 日期解析共用 |
| `test10.mjs` | 127 | **v0.0.14 类别余额（信封预算）**：总可用 = 当期预算 × N% / 可配置余额 / `set category` 多类别原子性与 `off`·`reset` / 超额只能减不能加 / 使用率（含分摊）/ 预警阈值与"未超标完全不渲染" / 顶栏与 `budget` 的圆点顺序 / 归一化与撤销 / 配置弹窗实时预览与单命令回灌 / **静默开关**（`nowarn` 与勾选框只关警告，不改金额与合计） |
| `test11.mjs` | 70 | **v0.0.15 周期设置**：`config set period\|periodstart\|periodend` 三种写法与边界（不含今天 / 1 天 / >366 天 / 非法日期）/ 旧写法兼容 / 「配置周期」弹窗天数自动同步与校验不落库 / 补全 / 归一化放宽到 366 |
| `test12.mjs` | 65 | **v0.0.15 经常性支出 `recur`**：持续 × 频率（日/周/周期/月）/ 月末夹取不漂移 / 分摊与单日回落 / 500 笔上限 / 一次撤销 / 统计口径（list·search·summary·窗口）/ 持久化 / 「记一笔」第三选项卡预览与回灌命令 |
| `test13.mjs` | 50 | **持久化容量**：`localStorage` 写满（`QuotaExceededError`）时 `.json` 仍全量落盘 / 落盘内容取自内存 `state`（非从 localStorage 复制）/ 每次全量快照（非增量）/ 关闭自动写盘时数据仅在内存的风险 / 预计最大可记账条数换算（实测配额 5,241,856 字符） |
| `test14.mjs` | 269 | **v0.1.2 负可用对照修复 + v0.1.1 钱包间转账 + v0.1.0 三页外壳 + 钱包 + 设置页**：钱包归一化/迁移/备份往返 / `wallet` 命令族（add·in·out·tr·mv·use·name·del·log）与全部非法输入 / 付款口径 = **总价**且只算**截至今天** / `$钱包` 位置无关（含 `$"带 空格"`）/ 预算可用为负时对照差值按 0 计、不超过钱包余额 / 「记一笔」三个选项卡的支付钱包下拉与命令回灌 / 页面切换（主页五元素收起、浮层全关、回显条最多 30 行）/ 钱包页内联表单（新建·存入·取出·转账·重命名·两步删除）/ 设置页**同一个面板 DOM** 在卡片与遮罩层之间搬动、数据没变不回填 / 月起始日收进 `config` / `@日期` 非法日期不再落库 |
| `test15.mjs` | 94 | **v0.1.3 仅记账模式（未设预算）**：`budget = 0` 的语义与归一化（0 合法、0.001 仍非法）· 命令入口（`budget off` / `budget default 0` / `config set budget 0` / 旧写法 `set budget 0`）· 应投停用且**历史应投与已投不清零** · 顶栏与理财条收起 · 记账版 `budget` 页 · `summary`/`report`/`chart`/`export`/`forecast`/`assets` · 设置页摘要与「不设预算」按钮 · 消费口径一致与预算模式回归 |
| `test16.mjs` | 163 | **v0.2.0**：`budget log` 逐期明细（口径同源/只读/limit/仅记账形态）· `export csv`（BOM/CRLF/RFC4180 转义）· 批量粘贴导入（CSV/TSV/空格、列顺序自由、错误行、一步撤销、命令通道）· 导入前预览（差异/版本过新拒绝/确认与取消）· 批量 `del` / `update cat` · 历史持久化与 `Ctrl+R` · M3 解析入口 · M5 `data-action` 拆分 · M7 `BACKUP_FORMAT`；**v0.2.1**：M4 弹窗骨架与控件 ID（9 个弹窗类/前缀清零/按钮语义色）· M6 错误策略三档（无空 catch、逐处标注、E2 必带 `errWarn`）· M8 事务化 `mutate`（回滚/上抛/不压栈/不落盘/导入半更新）；**v0.2.2**：金额边界（负数/零/非数字/不足一分拒绝、千分位在 `add`/`update`/`amort`/`recur`/`wallet add` 与弹窗预览同一口径）· `created` 读取点（`list` 行/CSV 末列/报告）· `allocRecordId` 唯一取号 · 分区注释标题统一 |
| `test17.mjs` | 167 | **v0.2.0**：终端配色主题（名字解析/`set theme`/撤销重做/备份往返/设置页按钮回灌/主题 CSS 只含颜色令牌/JS 无新增颜色字面量/色板重建/重绘替换）· 趋势线（参数解析/累计口径恒等式/单独出图/叠加/默认不出现/单桶提示/重画摘旧节点/补全）· **v0.2.3**：类别候选菜单（自绘浮层 `#catPop`：聚焦/输入展开与筛选、条目文字=类别名、换主题后仍一致、↑↓+Enter 选中、Esc 收起、点外部收起、点候选回填、浮层自身滚动不关闭、容器不拦 `mousedown` 滚动条可拖、纯文本渲染；真实事件接线 EV1–EV8） |
| `test18.mjs` | 112 | **v0.2.3 周期编号**：以账本起点为 #1 的正算/逆算（滚动/按月/月起日/epoch 吸附，与发放链同口径）· 顶栏 `周期#N` · 「手动输日期」弹窗周期编号输入（提示区对应日期：已结束/当前周期/尚未开始、日期→月份→周期优先级、非法校验、失焦归一、回灌命令）· 命令 `@周期#N`（list/search/summary/chart/report 同一解析） |
| **合计** | **2212** | 权威值见 `run-all.mjs` 顶部 `SUITES` |

## 环境变量（都有默认值，通常不用设）

| 变量 | 默认 | 用途 |
| --- | --- | --- |
| `BT_HTML` | `<仓库>/index.html` | 换被测文件 —— **变异测试**就靠它指向改坏的副本 |
| `BT_README` | `<仓库>/README.md` | M1 护栏校验的命令表来源 |
| `BT_FIXTURE` | `tests/fixtures/user_backup.json` | 换账本夹具；指向真实备份即做"实弹冒烟" |

```powershell
# 拿真实账本跑一遍(不写入仓库, 只读)
$env:BT_FIXTURE="C:\...\budget_term_backup.json"; node tests/run-all.mjs
```

> ⚠️ **真实备份不会全绿，这是预期的**：一批断言把夹具的 `settings`（周期/锚点/预算）连同冻结时钟一起用
> （`T3.2`、`T24.1/2` 等），真实账本的周期配置与 2027 合成时间线天然不一致，必然红几条。
> `BT_FIXTURE` 只用来回答"**有没有新增崩溃/异常**"；要全绿请用默认的合成夹具。

## 夹具：`fixtures/user_backup.json` 是**全合成数据**

> 这一点与 `HANDOVER.md` §1.3 的描述不同，务必留意。

- 原装置里的 `fixture_user_backup.json` 经核对是**真实账本的未脱敏子集**（记录与真实账本逐条逐字节相同，
  备注是用户真实消费内容；`settings` 也是用户真实配置）。把它放进 git 跟踪路径等于把个人账目推上远端，
  违反 `HANDOVER.md` §5.2 B9 与 `.gitignore` 的立意，因此**未采用**。
- 现用的是**全合成**夹具，与任何真实账目无关：
  - `settings`：预算 `1200`、当期覆盖 `{"2027-08-15":900}`、阈值 `[80,100]`、日额 `50`、
    利率 `0.02/0.08`（应用默认）、锚点 `2027-07-30`、起点 `2027-08-04`（**故意不是周期边界**）——全部为编造/默认值；
  - 记录：`id` 重排为 `1..153`、日期全部编造在 `2027-07-15 .. 2027-08-30`、金额与备注编造，
    但**结构性边界照旧保留**：16 天滚动周期、跨两个周期、两种键形（有/无 `mmPaid`/`idxPaid`）、
    已投模式（全额/未投）、9 个通用类别。
  - 已核对：与真实账本**无任何一行相同**，且不含真实账本用到的任何日期。
- 关键点：**不要**为了省事把真实账本拷进 `tests/fixtures/`。`.gitignore` 只屏蔽仓库根目录的
  `budget_term_backup.json`，`tests/fixtures/*.json` 是会被提交的。
- 为什么这样够用：夹具相关断言（`T1.2` granted=2100、`T24.1` 周期链、`T3.x` 周期网格）都由
  **`settings`** 驱动，与记录金额/备注无关；命令冒烟只要求 id 1–4、`2027-08-04`、`2027-08` 的记录存在。
- 需要真实数据兜底时用 `BT_FIXTURE`（上表）：可以对着**当前**真实账本跑一遍，
  既不写入仓库也不回显内容，是真实数据冒烟的正规姿势。

## 冻结时钟（关键）

装置用 `loadApp({now:"2027-08-30"})` **冻结"今天"**。应用大量逻辑以 `todayYMD()` 为基准，
不冻结就会出现"换一天跑就全红"的假故障（`HANDOVER.md` §4.1 / 失败模式 F4）。
新增断言若依赖具体日期，**必须**用冻结时钟，不要写死当天日期。

## 真实浏览器验证（生成器）

```powershell
$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

# 生成演示页(默认写到系统临时目录, 不污染仓库; 也可以传第一个参数指定路径)
node tests/gen-clean.mjs $env:TEMP\bt-clean.html     # 只跑命令(含 amort) → 截图
node tests/gen-probe.mjs $env:TEMP\bt-probe.html     # 注入探针 → --dump-dom 取值
node tests/gen-tab.mjs   $env:TEMP\bt-tab.html       # 真实按键驱动 Tab 补全
node tests/gen-help.mjs  $env:TEMP\bt-help.html      # 只看 help 排版
node tests/gen-amort.mjs $env:TEMP\bt-amort.html     # 真实点击「分摊成本」选项卡 + input 事件 → 面板/预览探针
node tests/gen-window.mjs $env:TEMP\bt-window.html   # 分摊"窗口口径"端到端探针(冻结时钟 + 真实按键驱动)

# 取值探针: 读运行期 COLOR / 列宽 / 是否横向溢出
& $edge --headless=new --disable-gpu --no-first-run "--user-data-dir=$env:TEMP\bt-ep" `
  "--window-size=1400,900" --dump-dom "file:///$($env:TEMP -replace '\\','/')/bt-probe.html" |
  Select-String '>PROBE::(.*?)::END<'

# 截图(1400 与 520 两档)
& $edge --headless=new --disable-gpu --no-first-run "--user-data-dir=$env:TEMP\bt-sc" `
  "--window-size=520,900" --virtual-time-budget=3000 "--screenshot=$env:TEMP\bt-520.png" `
  "file:///$($env:TEMP -replace '\\','/')/bt-clean.html"
```

**三个坑（都踩过）**

1. `--window-size` 与 `--user-data-dir` / `--screenshot` 这类"值里有逗号或变量"的参数**必须整体加引号**：
   写成 `"--window-size=$w,900"`。不加引号时 PowerShell 会把 `$w,900` 当数组拆开，
   Edge 收不到宽度，量出来的是默认窗口（表现为三档宽度结果一模一样）。
2. `--virtual-time-budget` 与 `--dump-dom` 同时用可能拿不到输出；探针页不要在 `setTimeout` 里跑，
   在 `load` 事件里同步跑完再写 DOM。`--dump-dom` 会把 `<script>` 源码也打出来，
   正则要匹配渲染后的节点文本（`>PROBE::…::END<`），别匹配到脚本源码；
   取**最后一个** `PROBE::`（用 `LastIndexOf`）最稳。
3. **`--dump-dom` 的输出经管道会丢**：`& $edge ... | Select-String ...` 有时候返回 0 字节。
   改用重定向（实测稳定）：
   ```powershell
   $p = Start-Process -FilePath $edge -ArgumentList @("--headless=new","--disable-gpu","--no-first-run",
          "--user-data-dir=$dir","--window-size=1400,900","--dump-dom","$base/bt-probe.html") `
        -RedirectStandardOutput "$dir\dom.txt" -NoNewWindow -Wait -PassThru
   Get-Content "$dir\dom.txt" -Raw
   ```

## 变异测试（证明护栏真的有效）

把已知缺陷改回去，确认对应断言会红。装置已用此法验证 **191 组**（脚本 184 组 + 早期手工 7 组），覆盖全部 **18** 个套件。

**v0.0.6 起有脚本**（推荐照它加一组，别手搓）：`node tests/mutate-amort.mjs` 一次跑 184 组、
自动校验"变异点恰好命中一次"、并汇总哪些没被抓住。

| 变异体 | 套件 | 还原的缺陷 | 结果 |
| --- | --- | --- | --- |
| `m_color` | test3 | 只改 CSS 令牌、不动 JS 兜底值（颜色双轨，H1） | C2 红 |
| `m_responsive` | test3 | 删掉 `header` 的 `flex-wrap:wrap` | R header 换行 红 |
| `m_commands` | test4 | 登记表里抹掉 `config`（清单漂移，M1） | 6 条红 |
| `m_atdate` | test5 | 让 `@日期` 重新占槽位（M2） | 5 条红 |
| `m_ratio` | test | 比例区间改回开区间（端点被拒，F5） | 8 条红 |
| `m_stale` | test | 失效行不再提示失效（假成功，B7） | T12.2 红 |
| `m_header` | test2 | 拿掉 `set budget` 后的 `refreshHeader()`（H4/F10）—— **v0.09-rev.2 后该调用点已不存在**，改由下面 3 组守护 | T21.1 红 |
| `m_commit_exit` | test2 | 去掉 `runCommand` 出口的 `commitIfDirty()`（H4 复发） | 8 条红 |
| `m_commit_refresh` | test2 | `commit()` 只 `save()` 不 `refreshAll()` | T21.1/2/3 红 |
| `m_commit_save` | test2 | `commit()` 只 `refreshAll()` 不 `save()` | T27.x 红 5 条 |
| `m_investfull_commit` | test6 | `doInvestFull` 不自提交且执行体内提前 commit（程序化入口改了不落盘） | 1 条红 |
| `m_amort_dispatch` | test4 | 抹掉 `dispatch` 的 `amort` 分支（F2） | 1 条红 |
| `m_amort_invest` | test | 投资改按**每天**算（投资被分摊，少算 N 倍） | 3 条红 |
| `m_amort_days` | test | `12月` 只当 12 天（不按 30 天/月折算） | 3 条红 |
| `m_amort_bounds` | test | 放宽天数上限（越界天数不再被拒） | 3 条红 |
| `m_amort_tab` | test5 | 切选项卡时不换面板（点了没反应） | 4 条红 |
| `m_amort_total` | test | 归一化时丢掉摊销总价（旧备份导入失真） | 4 条红 |
| `m_amort_window_sum` | test | **只按记账当天求和**（其余天数的钱不计入消费，v0.0.7 修的缺陷） | 9 条红 |
| `m_amort_window_rows` | test | **只按 `r.date` 筛选窗口**（窗口内其余天查不到这笔分摊） | 3 条红 |
| `m_amort_day_precision` | test5 | **起始日期吸到每月 1 号**（丢掉用户选的日，v0.0.8 修的缺陷） | 4 条红 |
| `m_payfull_cmd` | test6 | 抹掉 `doPay` 的 `full` 分支（全额投资又只剩鼠标，H5） | 6 条红 |
| `m_config_btn` | test6 | 拿掉工具栏 `config` 按钮（H5） | 1 条红 |
| `m_invest_button` | test6 | 按钮绕过命令直调 `doInvestFull`（通道再次不对称，H5） | 2 条红 |
| `m_edit_branch` | test6 | `openEdit` 不回 edit 模式（edit 分支又成死代码，H5） | 9 条红 |
| `m_edit_submit` | test6 | 编辑提交拼成 `add` 命令（编辑变成新建一条，H5） | 2 条红 |
| `m_edit_tab_lock` | test6 | 编辑模式仍可切到分摊选项卡（H5） | 1 条红 |
| `m_chart_dispatch` | test7 | 抹掉 `dispatch` 的 `chart` 分支（命令又只剩登记表，F2） | 74 条红 |
| `m_chart_both` | test7 | `both` 退化成只画柱状图（饼图选项失效） | 14 条红 |
| `m_chart_bucket_window` | test7 | 柱桶金额又按 `r.date` 求和（分摊成本除记账当天全漏，F13） | 5 条红 |
| `m_chart_pie_count` | test7 | 饼图占比按笔数而不是按金额 | 2 条红 |
| `m_report_summary` | test7 | 合并入口又丢掉总结报告（只剩图表） | 4 条红 |
| `m_report_both` | test7 | 合并入口退化成只画柱状图（要求同时出两图） | 8 条红 |
| `m_report_date_modal` | test7 | 手动输日期弹窗又拼回 `list` 命令 | 2 条红 |
| `m_report_date_window` | test7 | 填了具体日期却按整月统计 | 2 条红 |
| `m_wallet_pay_amount` | test14 | 钱包扣款按"每天金额"而不是总价（分摊只减一点点） | 3 条红 |
| `m_wallet_future` | test14 | 未来日期的支出提前扣钱包（"截至今天"口径丢失） | 2 条红 |
| `m_wallet_default_assign` | test14 | `doAdd` 不写默认钱包（记录永远未指定、余额不减） | 22 条红 |
| `m_wallet_token` | test14 | `$钱包` 被忽略（选了钱包也按默认钱包付款） | 31 条红 |
| `m_wallet_norm_dup` | test14 | 归一化放过重名钱包（`$钱包` 指向不明） | 3 条红 |
| `m_wallet_window` | test14 | 钱包本期支出按 `r.date` 求和（分摊只算记账当天） | 2 条红 |
| `m_page_hide` | test14 | 换页不收起主页（两页叠在一起） | 1 条红 |
| `m_settings_mount_dup` | test14 | 设置页不挂载既有面板（表单消失/被迫复制第二套） | 2 条红 |

做法：改一份副本 → `$env:BT_HTML` 指过去 → 跑对应套件，**必须变红**。新写的护栏也应做一次。

> **两条经验**：① 多行变异模式要按**实际行尾**归一（本机工作区是 CRLF），否则报"命中 0 次"——
> 那是脚本自己坏了，不能当通过；② 变异"没红"也可能是**被另一条护栏顺手拦住了**
> （`m_amort_bounds` 第一次就是被"每天不足 ¥0.01"拦下的），补一条**只针对该点**的断言才算真守住。

## 目录结构

```
tests/
├─ run-all.mjs            单一入口(18 套件 + 基线校验, 合计 2212)
├─ mutate-amort.mjs       变异测试(184 组: v0.2.3 周期编号 8 + 类别候选菜单 5 + v0.2.2 遗留项 5 + v0.2.1 6 + v0.2.0 主题/趋势线 10 + v0.2.0 8 + 其余 142; 明细见 MUTANTS)
├─ browser-smoke.mjs      真实浏览器冒烟(无头 Edge/Chrome, file://, 1400 + 520, 44 条断言; 找不到浏览器时跳过并以 2 退出)
├─ env.mjs                路径解析单一入口(仓库根 / HTML / README / 夹具)
├─ dom.mjs                极简 DOM stub(元素/classList/style/事件/localStorage)
├─ app.mjs                加载 index.html 内联脚本并暴露内部符号 loadApp({seedStorage, now, navigator, TMap})
├─ test.mjs test2..test18 18 个套件(含 test17 配色主题·趋势线专项 / test18 周期编号专项; test6 H5 专项 / test7 图表专项 / test8 地点专项 / test9 查找专项 / test10 类别余额专项 / test11 周期设置专项 / test12 经常性支出专项 / test13 持久化容量专项 / test14 三页外壳·钱包·设置页专项 / test15 仅记账模式专项)
├─ gen-clean/gen-help/gen-probe/gen-tab/gen-amort/gen-window/gen-h5/gen-chart/gen-ledger/gen-theme.mjs   浏览器验证用页面生成器
└─ fixtures/user_backup.json                            合成账本夹具(无真实数据)
```
