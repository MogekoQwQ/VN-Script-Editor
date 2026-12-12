import { APP_NAME, APP_VERSION } from "../constants/app"

const REPOSITORY_URL = "https://github.com/MogekoQwQ/VN-Script-Editor"

export function AboutPanel() {
  return <div className="about-panel">
    <div className="about-panel-title"><strong>{APP_NAME}</strong><span>v{APP_VERSION}</span></div>
    <p className="panel-hint">面向视觉小说及文字冒险创作的剧本编辑器。</p>
    <div className="stats-list">
      <div className="stats-row"><span>开发者</span><span>Mogeko</span></div>
      <div className="stats-row"><span>开源许可</span><a href={`${REPOSITORY_URL}/blob/main/LICENSE`} target="_blank" rel="noreferrer">MIT License</a></div>
    </div>
    <nav className="about-links" aria-label="项目链接">
      <a href={REPOSITORY_URL} target="_blank" rel="noreferrer">GitHub 仓库</a><span aria-hidden="true">·</span>
      <a href={`${REPOSITORY_URL}/blob/main/README.md`} target="_blank" rel="noreferrer">使用说明</a><span aria-hidden="true">·</span>
      <a href={`${REPOSITORY_URL}/issues`} target="_blank" rel="noreferrer">问题反馈</a>
    </nav>
  </div>
}
