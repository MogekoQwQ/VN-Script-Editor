# 当前技术架构

本文回答“当前代码怎样实现”。更新至 2026-12-11：阶段 1～6 已落地；具体差距和待验证事项见 [ROADMAP](./ROADMAP.md)。需求见 [SPEC](./SPEC.md)，测试方法/证据见 [TESTING](./TESTING.md)。

## 1. 技术栈与数据

- React 18、TypeScript strict、Vite 5、TanStack React Virtual 3.14.x、vite-plugin-pwa；依赖以 [package.json](../package.json) 和锁文件为准。无后端、无额外全局状态库或编辑器内核。
- [src/main.tsx](../src/main.tsx) 使用 StrictMode 挂载 App；[src/types.ts](../src/types.ts) 定义 `VNProject`、`ScriptLine`、`CharacterProfile`。
- 当前文件 `version` 为 1，与应用 `0.1.0` 不同；JSON `.vns` 保存 title、characters、lines、settings、meta，兼容旧 `.json/.vns.json` 文件选择。
- `CharacterProfile.id` 是可选自定义值（空串/全空白表示名称默认值）；color 同存角色对象，排序在 `settings.characterOrder`。`settings.indent` 存在但当前输出不使用它。
- 当前项目名、字号、阅读宽度、角色资料、Ren'Py 标题选项随项目保存；其他工具偏好走独立 UI 存储。目标“不进历史”不要求把这些字段都移出项目文件。

## 2. 核心更新与历史

入口 [src/App.tsx](../src/App.tsx)：`project` 为当前文档；`projectRef` 为事件读取桥梁，`setProjectDirect` 同步两者，并立即把同一个不可变项目引用交给自动保存调度器（不等待 React effect）；调度器不提供独立的正文编辑来源。输入通过 `handleContentChange/handleSpeakerChange` 和 `updateProjectLive` 复制数组并替换目标行。

```text
LineEditor 输入 → beginProjectEdit → live 更新 project
    → 完成操作角色投影/增量文档索引/搜索/统计派生 → Editor/Outline/RightPanel；setProjectDirect 同步排程保存
字段结束 → finalizePendingEdit
独立行操作/替换 → commitProjectUpdate → finalize → commitProject
```

H1 的 `HistoryFrame` 只保存 lines 与焦点范围，不再保存项目元数据、设置和角色表。H2 的 `captureHistoryFrame` 共享不可变 lines，`hasHistoryChanges` 先比较数组/行引用，再比较变化行的 id/speaker/content（无 JSON 序列化）；上限 100。字段完成及批量事务仅实际正文变化时入栈/清 redo；项目名、阅读/导出设置及角色资料直接更新项目并正常保存，不进入正文历史。`restoreHistoryFrame` 把历史 lines 与当前项目组合，再同步角色资料。`visibleHistoryTarget` 为折叠内历史焦点选择可见上下文；Editor 不因 activeLineId 变化自动展开，主动 scroll/focus 请求仍按需展开。进入字段创建轻量引用帧，原生撤回到相同文字不形成历史。最多 100 个数组仍有引用槽及旧对象保留成本，量化见 TESTING。

## 3. 编辑、布局、选择与滚动

- [Editor.tsx](../src/components/Editor.tsx)：可见行、foldable blocks、折叠集、虚拟列表、editingTarget、focus/scroll request、gutter 拖选、范围隐藏保护。
- [LineEditor.tsx](../src/components/LineEditor.tsx)：展示文本/单字段 input 或 textarea、speaker 补全、按键与 blur；memo 比较器忽略多数回调，新增闭包依赖需检查陈旧回调风险。
- overscan 10，编辑行通过 rangeExtractor 保留，避免离屏卸载编辑控件。可见 ID 顺序来自 DocumentIndex.order 与折叠集合，getItemKey/可见索引只在该顺序改变时更新；实际显示始终按索引读取最新 lines。
- [rowHeight.ts](../src/utils/rowHeight.ts) 按不可变行 WeakMap 与字号/宽度/阅读宽度缓存逐字估算（每行只留一个排版变体）；公共 measureElement/ResizeObserver 实测挂载行，保留分数高度，不使用库默认整数舍入。变更行经公开 resizeItem 更新离屏尺寸；隐藏变更留在 pending 集合直到展开，删除则清理。全局排版调用 measure 清缓存，保留最近可见行/偏移，并在最多四个 rAF 内按实测校正；滚轮/触摸/点击/编辑区按键取消，卸载取消待执行帧。[textareaLayout.ts](../src/utils/textareaLayout.ts) 现代 Chromium 由 field-sizing:content 直接按原生排版自适应，避免整数 scrollHeight 引起分数行盒差异；不支持时才用共享帧/宽度观察调整活动 textarea。
- [App.css](../src/App.css) 的 `.virtual-script-row` 承担实际行背景；active/selected 使用绘色、内阴影和绝对伪元素，没有按选区改 height/padding。此修复应保留。speaker 展示单行省略/title 与 input 同高；正文两态边框/最小高度一致，仅尾随换行补占位。L1 矩阵已验证，范围/限制见 TESTING。
- [useScrollbarDrag.ts](../src/hooks/useScrollbarDrag.ts) 在原生滚动条拖动时冻结表面高度、暂停程序补偿，释放按行 ID/偏移恢复并保持贴底；不是关闭真实测高。
- 当前 `activeLineId/lastFocusedLineId`、选区端点、`isTextEditing`、Editor.editingTarget、请求及 DOM 焦点共同维护。[lineRange.ts](../src/utils/lineRange.ts) 按共享顺序 Map 解析 start/end/count，可见行直接按原文索引判断选中，不创建范围 ID 集；隐藏操作只在提交时按完整折叠块区间求交，展开后提示再次操作。App 焦点及选区统计复用共享 Map；拖选期间不计算范围统计。正文行复制/删除等实际事务仍枚举完整选区。
- [useWritingScroll.ts](../src/hooks/useWritingScroll.ts) 管理暂停/拖选及单帧文末最小可见检查；只在主动编辑/模式开启时进行打字机定位，不观察普通 active/索引更新居中。任意光标位置由 Chromium 原生跟随；文末按实际字段行盒补可见余量，不建立文字镜像。手动滚动取消虚拟器请求及 F1 布局校正，输入恢复跟随；超高行点击不居中到远离光标的位置。导航用 center，历史用 auto 并定位可见祖先，同 ID 历史恢复也可请求最小定位。
- [lineOperations.ts](../src/utils/lineOperations.ts) 解析完整范围、复制插入时生成新 ID；[clipboard.ts](../src/utils/clipboard.ts) 提供结构行/系统纯文本校验与原生读写。App 在读取前捕获粘贴目标，并按 A1 检查会话/请求及目标有效性；[useLineRangeDrag.ts](../src/hooks/useLineRangeDrag.ts) 连接 DOM 指针/窗口生命周期，[rangeDrag.ts](../src/utils/rangeDrag.ts) 管理单 rAF 边缘循环、指针身份、最新端点及结束；一帧最多一次命中/滚动，抬起另补尚未处理的最终端点。命中仅访问挂载行，靠近上下边缘逐渐加速（当前最大1200px/s，帧间隔限制32ms），到边界停止空转。

- G2 的拖选监听以稳定 controller 安装一次，通过 ref 读取最新回调；不会因父组件重渲染误发结束。pointerup/cancel、Escape 等非修饰键、pointerout 离开文档（忽略已卸载虚拟节点）、blur、hidden/pagehide/freeze、resize、导航/顺序变化及卸载停止并取消帧；窗口原生方法通过适配回调调用。writingScroll.selection 明确暂停写作居中及布局校正，结束后仍等主动编辑恢复。

## 4. 结构、角色、查找与面板

- [documentIndex.ts](../src/utils/documentIndex.ts) 的 DocumentIndex 是 App 会话内派生缓存，不写正文：比较不可变行引用，按 ID 顺序稳定共享 Map；行投影 WeakMap 记录结构标记/是否非空。顺序或结构类型变化重新解析；Menu 范围相关的空/非空变化及 Option 空文字更新诊断；块几何相同则复用 blocks。普通非空正文输入不重建结构或目录。目录树仅在结构/标题、Menu/Option 文字变化时重建。
- [scriptStructure.ts](../src/utils/scriptStructure.ts) 保留全量解析器作为实际导出校验及增量结果的测试对照；[outline.ts](../src/utils/outline.ts) 构建目录树，Outline 消费共享树并协调默认折叠。ExportPanel 复用共享诊断，不在普通编辑时再次扫描正文；实际点击 Ren’Py 输出仍重新校验最新正文。
- [editorWork.ts](../src/utils/editorWork.ts) 提供可选计数订阅，隔离夹具记录结构解析/目录/顺序索引、估算查找/实际估算/DOM 测高及拖选帧/命中次数。生产无订阅、不保留样本或启动计时器；不作为数据或布局来源。
- [characterSync.ts](../src/utils/characterSync.ts) 的 `synchronizeProjectCharacters` 是完成操作后的统一同步器：speaker trim，按完整 lines 创建/保留/清理资料，清除无效排序引用并追加新角色；保留未变化行、资料、设置和项目引用，不改变 content。`finalizePendingEdit`、`commitProject`、speaker 提交、D1 迁移、历史恢复及保存快照复用。只在完成操作/实际保存时扫描；活动输入不逐字同步。
- App 角色列表与 Editor 补全读取该完成操作投影的角色键，活动 speaker 中间字符串不更换资料行/候选。正文仍以最新完整 lines 为权威，角色表不能反向改写正文。`characters.ts` 保留安全字典查询、名称引用及候选/排序工具。
- `renameProjectCharacter` 只在主动全局改名时迁移资料及排序，批量替换行 speaker；重名/无效名称原样返回并由角色行内反馈。Enter 统一 blur 提交，composition/229 不提前提交；冲突提示引导使用说话人范围、完整匹配、区分大小写及全部替换。普通单行修改、复制/纯文本插入及查找替换经同步器创建/清理，不迁移源资料；纯文本 ID hint 使用安全规范化名称键，仅补新角色。
- H1 的 `restoreHistoryFrame` 从当前资料/角色排序与恢复后的 lines 重新同步，已清理角色重新默认创建。历史不持有角色/设置，非正文设置也不会建立记录或清空 redo。R2 默认创建空 id，`resolveCharacterExportId` 统一计算实际输出；输入框 placeholder 仅展示默认值。
- [speakerCommit.ts](../src/utils/speakerCommit.ts) 保留行类型切换前的 content；Editor/LineEditor 允许编辑 `#endmenu` 正文，采用 line-note 备注样式，Tab 可正常切换。
- [search.ts](../src/utils/search.ts) 统一转义字面查询后使用 Unicode RegExp 获取原文 UTF-16 坐标；非敏感模式为简单大小写折叠，不做语言区域化、规范化或多字符展开。完整匹配检验起止恰好覆盖整个字段（包括尾随换行）；查找/高亮/计数/定位和替换共用匹配规则，替换文本按字面拼接。App 的匹配选项独立默认关闭并缓存，正式批量替换先提交活动字段再重新计算；项目历史只包含正文事务。
- [SearchHighlightedText.tsx](../src/components/SearchHighlightedText.tsx)、[searchHighlights.ts](../src/utils/searchHighlights.ts) 使用 CSS Custom Highlight API 保留原文字塑形与断行；L1 已证实 mark 分片会改变布局，移除该回退。不支持 API 时展示完整原文，查找计数/定位/替换照常。
- [stats.ts](../src/utils/stats.ts) 用行对象 WeakMap 计数字符，树状数组查范围；普通编辑只重新计数变化行，但仍扫描数组确认变化。角色快照独立于选区；`calculateStats` 是测试全量对照，不应误删为废弃实现。
- [RightPanel.tsx](../src/components/RightPanel.tsx) 的 Section 关闭会卸载子组件；[PlainTextInsertPanel.tsx](../src/components/PlainTextInsertPanel.tsx) 草稿/候选状态局部保存，草稿由 RightPanel 的 usePlainTextInsertDraft 持有，解析按文本/规则缓存，收起卸载 UI 但保留会话草稿。`importPlainText.ts` 负责有限格式解析与候选确认。

## 5. 持久化、迁移与输出

- 项目 localStorage 键：`vn-script-editor-current-project`；UI 键：`vn-script-editor-ui-state`。[projectStorage.ts](../src/utils/projectStorage.ts) 的 readLocalProject 返回 missing/valid/invalid（原文及原因）/unavailable，valid 结果携带原始 raw 供写入基线核对，不执行删除；显式 version 仅接受 1 或缺省旧格式。App.loadInitialProjectState 复用 D1 统一校验/迁移，诊断失败交给 S1 保护。
- S1：每个 App 创建一个 createProjectStorage，invalid/unavailable 初始关闭写入闸门；save 检查恢复闸门、S3 写入授权及当前存储原文基线。恢复失败只渲染 [RecoveryPanel](../src/components/RecoveryPanel.tsx)，不挂载 Editor/RightPanel；全局项目快捷键也被阻断。内存初始化占位不作为可编辑项目或保存源。UI 偏好存储独立于项目槽。
- S1：新建/重置/导入的确认文案明确替换受保护原文；在恢复阻断时，候选校验成功后 replaceProjectState 经 replaceAfterConfirmation 重读可访问性并实际写入，成功才开放闸门、清理历史并切项目；失败保持保护。普通无数据/合法恢复及正常项目切换仍沿原流程。
- [recoveryBackup.ts](../src/utils/recoveryBackup.ts) 将捕获原文作为 text/plain 下载，异常返回 false；界面仅报告“已发起下载”，不承诺磁盘已保存。不可读时无备份按钮，可刷新重试。
- S2：[autosave.ts](../src/utils/autosave.ts) 的 createAutosave 以引用/修改版本跟踪最新项目及成功持久化版本；每次 update 只更新引用、状态和计时器，700ms 尾随防抖与首个待保存变更起 3000ms 期限并行。仅实际 write 时生成快照并经 S1 storage.save 序列化一次；失败保留 dirty/失败状态，后续编辑、生命周期或手动重试可以再次保存，不在空闲失败时无限重试。参数为当前实现选择，非绝对实时保障。
- bindAutosaveLifecycle 监听 document.visibilitychange(hidden) 和 window.pagehide，补写最新引用；去重已成功版本。清理只移除监听/取消计时器，不把 StrictMode effect 清理当退出保存。新建/导入/重置经 replace 取消旧期限并建立新版本；S1 明确替换已写成功时直接标记该版本已保存。C1 已移除专用于废弃清除入口的 suspend/idle，权限或恢复保护继续通过 canWrite/blocked 控制。
- [projectSaveSnapshot.ts](../src/utils/projectSaveSnapshot.ts) 为自动保存与项目导出共用同步快照入口：共享不可变 lines、复制外层/meta；在独立快照中按最新文本创建/保留/清理角色资料和排序，不修改活动项目、DOM 焦点、原生历史或编辑事务。S1 阻断后明确替换也通过此快照写入。快照保留活动 speaker 临时空白，D1 在导入/恢复候选中 trim 并校验模型；内存资料仅在 R1 完成操作边界同步/清理，不新增 pending speaker 文件格式。
- SavePanel 的本地保存状态来自调度器，导入/下载等提示由独立 operationStatusText 维护；下载成功发起不改变已持久化版本。失败保留提示并提供重试；[AutosaveFailureNotice.tsx](../src/components/AutosaveFailureNotice.tsx) 在保存面板内显示详细警示，收起时由标题/工具栏入口的异常图标提供提示，不主动抢焦点。visibility/pagehide 是尽力补写，进程终止、后台节流、存储权限/配额失败仍有限制。S3 协调见下文。
- S3：[singleWriter.ts](../src/utils/singleWriter.ts) 以 `vn-script-editor-current-project:writer` 为锁名，使用同源 [Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API) 的 exclusive/ifAvailable；持锁回调等待释放 Promise。无排队接管、steal、心跳或超时抢占。启动先只读，缺少能力/申请失败保持只读可导出。
- App 在持锁回调内重新 readLocalProject，storage.reset 更新原文基线，再 installProjectState 安装最新项目、清理历史/焦点/剪贴板并以会话 key 重挂载 Editor/Outline/RightPanel；完成后才发布 writer 状态、恢复 S2。初始化载入只作只读预览，不作为之后取得权限的保存源。非持有者不实时同步正文；普通只读实例在可见窗口focus/visibilitychange、pageshow/resume时尝试重新取得锁，成功仍走同一重读安装链，刷新也重新检查。conflict/unavailable不因focus自动申请，无轮询或排队抢占。
- createProjectStorage 默认无权限，不再隐式允许写入。save/明确替换均要求有效租约；每次实际写入前读取存储与 expectedRaw 精确比较，成功才推进基线。storage 事件只处理项目键/clear（忽略 UI/sessionStorage），focus/visible 时也核对；读取当前值以忽略过期事件载荷。发现变化撤销写权、取消保存定时器，保留当前内存用于导出，不自动用外部数据覆盖活动文本。
- WriterAccessNotice 仅生成只读/冲突/能力不可用的原因说明，经 saveNotice 放在 SavePanel 保存状态下方；正常/确认中不生成占位，RecoveryPanel 仍可内嵌异常说明。App 由 writerSaveStatusText 显示“只读模式”等保存状态；原有“导出项目”负责冲突副本备份，无单独权限栏、释放/申请/重读按钮或对应回调。S2失败重试保留，readonly时不重复显示可重试的保存失败说明。内部真实pagehide/freeze仍补写并释放，失败保留conflict，pageshow/resume不自动丢弃冲突内容；仅hidden不释放。epoch过期请求与StrictMode自竞争处理不变。
- App 的 workspace-shell 用统一四周 padding 包围 workspace-main，内层 app-shell 不重复 padding；三个面板使用公共可用高度，保留各自滚动。无独立底部状态栏，外边距只用于布局留白。`getSaveAttention` 由现有权限/保存失败状态派生文字和严重程度，RightPanel 在保存标题旁显示 SaveAttentionIndicator；侧栏收起时复用展开按钮显示标记和 Tooltip，正常状态无标记。详细保存失败由 SavePanel 内的 AutosaveFailureNotice 展示，重试/导出/权限操作继续调用原 S1–S3 边界。已移除旧状态栏专用的“查看保存”焦点请求，不新增项目或历史状态。
- [InfoTooltip.tsx](../src/components/InfoTooltip.tsx) 为可复用按钮提示：支持信息图标、异常图标及现有工具栏展开按钮的触发内容，鼠标悬停或键盘聚焦时将 Tooltip portal 到 body，按触发器实际位置及视口边界定位，滚动/resize 时更新，关闭后移除监听。不参与正文布局或项目状态；样式与状态反馈约束见 [UI](./UI.md#6-状态稳定与维护)。
- 工具栏结构样式集中在 App.css，公共入口为 panel-group/title（三级标题+右侧分隔线）、panel-form-row/content-column（固定标签列）、panel-actions-equal（两列按钮）。角色表头与记录共享四列grid且手柄在前；StatsPanel两组复用StatsRows。PlainTextInsertPanel格式信息按钮与radio标签并列，InfoTooltip不改变选项；ExportPanel仅scope=selection显示范围。AboutPanel读取constants/app统一名称/版本，署名取自LICENSE，项目/README/issues链接对应实际仓库；不维护独立版本或重复功能说明。
- UI 禁用正文编辑及项目资料/替换/行写操作；App 公共更新/历史入口同时检查实时权限，存储闸门是最终边界。字段文本原生复制、整行复制、查找导航、折叠、界面偏好及项目/Ren'Py/阅读稿导出保持可用。异步 file.text/剪贴板结果同时核对 S3 权限 epoch 与 A1 项目会话/请求；详见下文。
- 限制：Web Locks 只协调遵守协议的同源存储分区实例。legacy/外部脚本不受锁约束，localStorage 比较与写入也不是原子 CAS；事件和写前核对用于发现/阻断已检测冲突，不能保证任意不遵守协议代码在检查后绝不插写。PWA 安装/真实 BFCache/系统冻结专项仍见 TESTING。
- [projectValidation.ts](../src/utils/projectValidation.ts) 是恢复/导入及迁移器共同使用的外部格式白名单，`getProjectValidationError` 返回首个错误路径。允许 version 1 或缺版本旧格式；lines 必须为对象数组，speaker/content 必须是字符串。根、行、角色资料、设置和 meta 的未知字段、错误类型、非有限数值及角色键 trim 冲突明确拒绝；不把无法解释的文字转为空串。可修复行 ID 不在外部形状检查中拒绝，Menu 完整性另由结构解析判断。
- [projectMigration.ts](../src/utils/projectMigration.ts) 自身先校验再生成独立候选：保留首个有效行 ID，预留全部原有效 ID 再修复缺失/错误/重复 ID；生成器碰撞追加后缀，不覆盖后续行。空文档补一条空白行；speaker/角色键及角色排序 trim，content 原样保留，排序去空去重。缺 title/设置/meta/角色资料字段补默认，有限字号/宽度限幅；颜色要求六位 hex，规范外围空白。
- 兼容现有历史中的 `characters: {名称: 导出ID字符串}` 和对象资料；保留每个已有字符串 ID（含空/空白及与旧默认相同的值），不猜测其来源。迁移候选经 R1 同步器补齐当前角色并清理未使用资料及排序；R2 消费端已统一解析可选 ID。`lookupCharacter` 只读自有属性；补全、显示、编辑、保存快照和导出均使用安全查询，`__proto__`/`constructor` 等可作为普通角色，改名复制字典不触发原型 setter。
- App 文件导入先读取、校验、迁移候选，再确认并调用统一替换边界；失败仅反馈，不提交候选或重置历史。`readLocalProject` 校验失败保留 raw，附具体字段诊断，S1 阻断后续写入；合法迁移仍以原 raw 作为 S3 比较基线，不因初始化修复自动改写存储。取得锁后的重读也走相同链路。保存快照不强制提交活动 speaker，恢复候选再 trim，完成操作已由 R1 同步器统一处理。
- A1：[asyncProjectScope.ts](../src/utils/asyncProjectScope.ts) 为每个 App 维护同步 session、独立 paste/import 请求序号和操作位置世代，不写入文件或历史。每次 `installProjectState`（新建/重置/导入/重新读取及取得写权）在 React 更新前递增 session，清理历史、剪贴板、焦点及拖选；原会话请求立即失效。App 本次 render 捕获 session，公共 canEdit 和结束编辑/焦点回调拒绝旧会话，防止旧子组件 blur/change 清理或修改新项目；组件仍按会话 key 重挂载。
- 焦点、范围与内部剪贴板 setter 同步更新 ref/state，异步入口无需等待 effect。粘贴在 await 前固定原选区末行（原文顺序）的 ID、内部剪贴板引用及请求标识；返回后核对权限、session、最新请求、位置世代和目标存在性。主动换位置/进入或继续字段编辑使该粘贴取消并提示，不能重定向或抢新焦点；目标删除不回退文末。有效结果仍经原 commitProjectUpdate 形成一次事务。
- 同类请求后发优先（即使新请求失败或被取消，也不回退旧请求）；paste/import 分通道，成功安装项目再统一使旧操作失效。导入 file.text 完成后核对身份，沿 D1 解析/迁移候选，再确认替换；读取期间项目引用变化会在确认中提示替换最新内容。旧成功/错误均不发布提示。SavePanel/RecoveryPanel 捕获 File 后同步清空 input，再等待读取，避免旧完成回调清除新选择；不强制活动字段失焦。
- [editorUiStorage.ts](../src/utils/editorUiStorage.ts)、[useEditorUiCache.ts](../src/hooks/useEditorUiCache.ts) 合并偏好，300ms 延迟及 pagehide 写入；不保存正文、查找/替换文本和纯文本草稿。项目会话 key 重建 Editor/Outline/RightPanel，清理原工具会话；收起仅卸载 UI，U1 草稿保持在 RightPanel 会话层。S3 权限变更与 A1 会话/请求检查共同隔离旧异步结果。
- [exportRenpy.ts](../src/utils/exportRenpy.ts) 全文仍校验 Menu；`fragment:true` 跳过结构校验，以局部栈处理 Menu/孤立 Option/结束标记，复用普通行输出和转义，不读取选区外结构。空选项沿用 pass，endmenu 正文不进入脚本。[exportPdfHtml.ts](../src/utils/exportPdfHtml.ts) 生成 HTML 供打印，endmenu 按备注选项输出；可选 documentTitle 供选区文件/预览标题一致，全文默认标题保持。
- EX1：App 为现有 lineRangeSelection 补充明确选择标志（gutter/章节选择为真，普通焦点/字段/导航/历史恢复/会话替换为假），不新增独立选区端点。RightPanel 会话层持有 exportScope，Section 卸载不重置、项目 key 重挂载默认全文。ExportPanel 接收显示用端点/共享顺序索引；执行时 getter 读取 projectRef/选区 ref 和 DocumentIndex 最新索引，[exportRange.ts](../src/utils/exportRange.ts) 检查端点与实际行一致，切片复用原行/资料/设置。失效时拒绝而非回退全文；不调用编辑器隐藏范围 guard、事务或保存。`.vns` 原完整快照路径不受影响。
- importPlainText 的引号扫描单次还原 `\"`、`\\`、`\n`，未知转义原样保留；支持双引号旁白/名称及简单 token 台词，保留引号内空白，长 Ren’Py 名称不受中文冒号候选长度限制。token 无法反推显示名/资料，解析失败回退原文；不解析完整工程。
- C1 已移除无入口的清除回调/props 链及 storage.clear；存储边界仅需读取/写入，不暴露项目槽删除接口。新建/重置/导入和恢复后的明确替换各保留原有确认及写入保护。
- [vite.config.ts](../vite.config.ts) 统一 Pages base/PWA 路径；[deploy-pages.yml](../.github/workflows/deploy-pages.yml) 对 main push 构建部署。根目录生成的 vite.config.js/d.ts、tsbuildinfo、dist 已忽略，不是另一套业务源代码。

## 6. 模块依赖与修改边界

App 持有 project，Editor/Outline/RightPanel 消费文档及派生结果，输入回调返回 App 更新；utils 的解析、统计、迁移和输出大体可独立验证。App 集中文档事务、保存、历史、焦点、搜索和角色处理；Editor 集中虚拟化、测量、折叠和滚动。rangeVisibilityGuard 经 ref 从子组件注入父级，让行操作先查询可见性。

App 的 FocusField/请求类型来自 Editor，纯文本载荷类型来自面板；这是当前类型依赖，不是要求核心逻辑继续依赖 UI。state 与 projectRef、历史/交互 ref 并存，修改需检查同步时序、闭包和会话替换。实际布局由浏览器/CSS 实测与虚拟器估算共同完成，没有独立全文排版引擎。

当前字数采用去除空白后的 JavaScript 字符串长度（UTF-16 单元）。历史/一致保存快照及 F1 已按上文实现；不可变数组更新、派生引用确认和统计仍有 O(N) 扫描，虚拟器仍可能重算位置或查询缓存，不应把“未重新逐字估算”写成“没有全文遍历”。剩余计划见 ROADMAP。

当前没有独立的脚本行移动操作入口；SPEC 中移动行只规定未来操作的历史语义。
