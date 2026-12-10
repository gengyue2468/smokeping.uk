# 前端

## 技术栈

- **框架**：SvelteKit + Svelte 5（`@sveltejs/adapter-static`）
- **语言**：TypeScript
- **样式与组件**：Tailwind CSS v4、bits-ui、motion、svelte-radix
- **图表**：uPlot
- **状态与请求**：Zustand、Axios
- **工具链**：Vite、pnpm、Node.js 24+

## 目录结构

```text
src/
├── app.html                 # HTML 模板
├── lib/
│   ├── components/          # 图表、导航、侧边栏、SidePeek、弹窗、Tabs 等组件
│   ├── locales/             # 国际化文案（en、zh-CN）
│   ├── smokeping.ts         # API 类型与请求封装（/api/smokeping/*）
│   ├── smokeping.svelte.ts  # 响应式数据状态与自动刷新
│   ├── store.svelte.ts      # 持久化 UI 状态（Zustand）
│   └── sync.ts              # 同步元信息解析与过期判断
└── routes/
    ├── +layout.svelte       # 全局布局、导航与同步状态栏
    ├── +page.svelte         # 总览页
    ├── charts/              # 排行图表页
    ├── groups/              # 分组页
    └── targets/             # 目标详情页
```

## 环境变量

- `SMOKEPING_API_PROXY_TARGET`：开发/预览时 `/api` 代理地址，默认 `http://127.0.0.1:9108`
- `VITE_API_BASE_URL`：生产构建的 API 基地址，留空走同源 `/api`；可设置 `https://api.smokeping.uk`，请求将使用 `/smokeping/*`。开发模式始终走同源 `/api`。
- `VITE_SYNC_FRESHNESS_SECONDS`：可选，同步过期提示阈值（秒）
