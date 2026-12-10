# 当前技术架构

本文回答“当前代码怎样实现”。业务基准为 9bb0841，2026-12-10 审阅；本轮仅重组文档，未修改业务。需求见 [SPEC](./SPEC.md)，已知差距和候选方案见 [ROADMAP](./ROADMAP.md)，测试入口见 [TESTING](./TESTING.md)。

## 1. 技术栈与数据

- React 18、TypeScript strict、Vite 5、TanStack React Virtual 3.14.x、vite-plugin-pwa；依赖以 [package.json](../package.json) 和锁文件为准。无后端、无额外全局状态库或编辑器内核。
- [src/main.tsx](../src/main.tsx) 使用 StrictMode 挂载 App；[src/types.ts](../src/types.ts) 定义 `VNProject`、`ScriptLine`、`CharacterProfile`。
- 当前文件 `version` 为 1，与应用 `0.1.0` 不同；JSON `.vns` 保存 title、characters、lines、settings、meta，兼容旧 `.json/.vns.json` 文件选择。
- `CharacterProfile.id` 当前是已解析的字符串值，不是新规则的“可选自定义值”；color 同存角色对象，排序在 `settings.characterOrder`。`settings.indent` 存在但当前输出不使用它。
- 当前项目名、字号、阅读宽度、角色资料、Ren'Py 标题选项随项目保存；其他工具偏好走独立 UI 存储。目标“不进历史”不要求把这些字段都移出项目文件。

## 2. 核心更新与历史

入口 [src/App.tsx](../src/App.tsx)：`project` 为当前文档；`projectRef` 为事件读取桥梁，`setProjectDirect` 同步两者。输入通过 `handleContentChange/handleSpeakerChange` 和 `updateProjectLive` 复制数组并替换目标行。

```text
LineEditor 输入 → beginProjectEdit → live 更新 project
    → 角色/结构/搜索/统计派生 → Editor/Outline/RightPanel → 保存 effect
字段结束 → finalizePendingEdit
独立行操作/替换 → commitProjectUpdate → finalize → commitProject
```

当前 `beginProjectEdit/createHistorySnapshot` 深拷贝整个项目；`areProjectsEqual` 全文 JSON 比较；历史上限 100，`restoreHistoryProject` 恢复完整项目。[src/utils/history.ts](../src/utils/history.ts) 负责复制、比较、路由和附近焦点选择；焦点提示通过 WeakMap 关联快照。当前字号、宽度、颜色、导出设置会进入历史，其他设置可被连带恢复，均与目标不同。

## 3. 编辑、布局、选择与滚动

- [Editor.tsx](../src/components/Editor.tsx)：可见行、foldable blocks、折叠集、虚拟列表、editingTarget、focus/scroll request、gutter 拖选、范围隐藏保护。
- [LineEditor.tsx](../src/components/LineEditor.tsx)：展示文本/单字段 input 或 textarea、speaker 补全、按键与 blur；memo 比较器忽略多数回调，新增闭包依赖需检查陈旧回调风险。
- overscan 10，编辑行通过 rangeExtractor 保留，避免离屏卸载编辑控件。当前 `visibleLines` 变化会重建 `getItemKey` 和可见索引，包括普通正文输入。
- [rowHeight.ts](../src/utils/rowHeight.ts) 逐字估算未测行；虚拟器 ResizeObserver 实测挂载行。[textareaLayout.ts](../src/utils/textareaLayout.ts) 用共享帧/宽度观察调整活动 textarea，高度变化不反复触发自身。
- [App.css](../src/App.css) 的 `.virtual-script-row` 承担实际行背景；active/selected 使用绘色、内阴影和绝对伪元素，没有按选区改 height/padding。此修复应保留。说话人展示目前仍可折行；展示/编辑正文几何未完成真实验证。
- [useScrollbarDrag.ts](../src/hooks/useScrollbarDrag.ts) 在原生滚动条拖动时冻结表面高度、暂停程序补偿，释放按行 ID/偏移恢复并保持贴底；不是关闭真实测高。
- 当前 `activeLineId/lastFocusedLineId`、选区端点、`isTextEditing`、Editor.editingTarget、请求及 DOM 焦点共同维护。`lineIdsInRange` 每次扩选构造集合，App 焦点校正也扫描全文。
- `typewriterMode` 居中依赖 activeLineId 和 visibleIndexes，因此普通输入可重复触发；主动 reveal 与历史恢复可能展开折叠，目标尚未满足。
- [lineOperations.ts](../src/utils/lineOperations.ts) 解析完整范围、复制插入时生成新 ID；[clipboard.ts](../src/utils/clipboard.ts) 提供结构行/系统纯文本校验与原生读写。异步 paste 当前返回后才找插入目标，无会话保护；没有边缘自动滚动。

## 4. 结构、角色、查找与面板

- [scriptStructure.ts](../src/utils/scriptStructure.ts) 同时构建标题/Menu 范围并生成错误/警告（包括依赖 content 的空 Option、无可执行剧情诊断）；[outline.ts](../src/utils/outline.ts)、[Outline.tsx](../src/components/Outline.tsx) 构建目录、协调新增折叠箭头默认值。目录独立于正文折叠，但当前清理/新增判定尚未验证历史恢复。
- [characters.ts](../src/utils/characters.ts) 扫描活动说话人、补资料、候选/顺序；当前不自动清理未使用资料，默认创建把带引号名称直接写入 id。`App.handleRenameCharacter` 迁移资料并改正文，遇冲突返回 false；无完整归并提示。
- [speakerCommit.ts](../src/utils/speakerCommit.ts) 当前仍清空 `#endmenu` 正文；Editor/LineEditor 仍禁用它的正文。此行为是待修复缺口，不是规范。
- [search.ts](../src/utils/search.ts) 当前 lowercase 后 indexOf，只有子字符串；App 另有替换匹配算法。长度变化 Unicode 会产生原文偏移错误，完整匹配和区分大小写选项均不存在。
- [SearchHighlightedText.tsx](../src/components/SearchHighlightedText.tsx)、[searchHighlights.ts](../src/utils/searchHighlights.ts) 优先 CSS Custom Highlight API，回退 mark；绘色不拆文字，回退实际断行待验。
- [stats.ts](../src/utils/stats.ts) 用行对象 WeakMap 计数字符，树状数组查范围；普通编辑只重新计数变化行，但仍扫描数组确认变化。角色快照独立于选区；`calculateStats` 是测试全量对照，不应误删为废弃实现。
- [RightPanel.tsx](../src/components/RightPanel.tsx) 的 Section 关闭会卸载子组件；[PlainTextInsertPanel.tsx](../src/components/PlainTextInsertPanel.tsx) 草稿/候选状态局部保存，当前收起即丢失。`importPlainText.ts` 负责有限格式解析与候选确认。

## 5. 持久化、迁移与输出

- 项目 localStorage 键：`vn-script-editor-current-project`；UI 键：`vn-script-editor-ui-state`。[projectStorage.ts](../src/utils/projectStorage.ts) 当前坏 JSON 会删除原槽；App 校验失败也清除并回退示例，后续可覆盖。
- 当前 App 保存 effect 每次项目变化即 JSON 序列化，再防抖 700ms；无最大等待、项目 pagehide 补写或多窗口保护。项目下载会复用 saved 状态，可能掩盖自动保存失败。
- [projectValidation.ts](../src/utils/projectValidation.ts) 校验宽松；[projectMigration.ts](../src/utils/projectMigration.ts) 补默认、规范旧角色值、限数字，但不去重 ID、不拒绝未来版本，空角色导出 ID 补非空默认。角色字典存在继承属性边界。
- [editorUiStorage.ts](../src/utils/editorUiStorage.ts)、[useEditorUiCache.ts](../src/hooks/useEditorUiCache.ts) 合并偏好，300ms 延迟及 pagehide 写入；不保存正文、查找/替换文本和纯文本草稿。项目替换 key 重建 Editor/Outline，但未统一清理全部工具草稿/异步请求。
- [exportRenpy.ts](../src/utils/exportRenpy.ts) 校验 Menu、生成片段；[exportPdfHtml.ts](../src/utils/exportPdfHtml.ts) 生成 HTML 供浏览器打印，当前跳过 `#endmenu`。解析器尚未还原 `\n`，不是完整 Ren'Py 工程解析器。
- `handleClearLocalProject` 和 props 链没有 UI 入口；`clearLocalProject` 仍被初始化失败调用，不能不看调用关系就整体删除。
- [vite.config.ts](../vite.config.ts) 统一 Pages base/PWA 路径；[deploy-pages.yml](../.github/workflows/deploy-pages.yml) 对 main push 构建部署。根目录生成的 vite.config.js/d.ts、tsbuildinfo、dist 已忽略，不是另一套业务源代码。

## 6. 模块依赖与修改边界

App 持有 project，Editor/Outline/RightPanel 消费文档及派生结果，输入回调返回 App 更新；utils 的解析、统计、迁移和输出大体可独立验证。App 集中文档事务、保存、历史、焦点、搜索和角色处理；Editor 集中虚拟化、测量、折叠和滚动。rangeVisibilityGuard 经 ref 从子组件注入父级，让行操作先查询可见性。

App 的 FocusField/请求类型来自 Editor，纯文本载荷类型来自面板；这是当前类型依赖，不是要求核心逻辑继续依赖 UI。state 与 projectRef、历史/交互 ref 并存，修改需检查同步时序、闭包和会话替换。实际布局由浏览器/CSS 实测与虚拟器估算共同完成，没有独立全文排版引擎。

当前字数采用去除空白后的 JavaScript 字符串长度（UTF-16 单元）。历史、保存、目录和角色计算的具体热点及改造方案在 ROADMAP，未来架构落地后再更新本文件；不能提前把共享历史或一致保存快照写成实现事实。

当前没有独立的脚本行移动操作入口；SPEC 中移动行只规定未来操作的历史语义。
