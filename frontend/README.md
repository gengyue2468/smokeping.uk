# 前端

## 技术栈

- **框架**：SvelteKit + Svelte 5（`@sveltejs/adapter-static`）
- **语言**：TypeScript
- **样式与组件**：Vanilla Framework 4、Canonical 图标、Ubuntu Sans / Ubuntu Sans Mono
- **图表**：uPlot
- **状态与请求**：Zustand、fetch
- **工具链**：Vite、pnpm、Node.js 24+

## 目录结构

```text
src/
├── app.html                 # HTML 模板（主题预绘制、API 预加载、统计脚本）
├── lib/
│   ├── api/                 # API 类型、请求封装与历史数据缓存
│   ├── components/          # 布局、图表、排行榜等共享组件
│   ├── config/              # 站点配置、探针术语与国际化文案
│   ├── patterns/            # 通用页面模式组件（错误页）
│   ├── stores/              # 持久化 UI 状态、主题、i18n 与数据状态
│   ├── styles/              # Vanilla Framework 主题与语义样式
│   ├── ui/                  # Canonical 图标、Tabs、Toaster
│   ├── utils/               # 数据推导、导航、时间与格式化辅助函数
│   └── views/               # 首页、目标、分组与排行视图
└── routes/
    ├── +layout.svelte       # 全局布局、侧边栏、错误提示条与页脚
    ├── +page.svelte         # 总览页
    ├── charts/              # 排行图表页
    ├── groups/              # 分组页重定向
    └── targets/             # 目标与分组详情页
```

## 环境变量

- `SMOKEPING_API_PROXY_TARGET`：开发/预览时 `/api` 代理地址，默认 `http://127.0.0.1:9108`
- `VITE_API_BASE_URL`：生产构建的 API 基地址，留空走同源 `/api`；可设置 `https://api.smokeping.uk`，请求将使用 `/smokeping/*`。开发模式始终走同源 `/api`。
