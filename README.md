# Vue 3 + Vite

This template should help get you started developing with Vue 3 in Vite. The template uses Vue 3 `<script setup>` SFCs, check out the [script setup docs](https://v3.vuejs.org/api/sfc-script-setup.html#sfc-script-setup) to learn more.

Learn more about IDE Support for Vue in the [Vue Docs Scaling up Guide](https://vuejs.org/guide/scaling-up/tooling.html#ide-support).

## 人工介入

Flow 单次复检可从本页跳转到局域网或 Tailscale 上的 Console。输入日常使用的 Console 地址，核对最新稿件后再在站点确认。链接只携带可选的观察编号，不带意见、签名或令牌。复检入口由站点单独启用，对可访问该站点的用户开放。

设置页和仓库列表均可打开 `feedback.html`，无需 GitHub 或 Gitee Token。它是独立的本地文件页面，不能派单、发稿或写入仓库。意见导出为无授权草稿，交给 wave-engine 受限本机操作端核对。只需准备草稿时无需 HTTPS、通行密钥或 Token。确认时请核对稿件版本、轮次、责任节点和具体动作。签署后再交给唯一写入端。仅可选的浏览器签名演练需预先登记专用 HTTPS 来源与设备、核对独立渠道提供的确认单摘要。不要在多项目共享域部署正式签名入口。

页面由 wave-engine 的 `console/static/feedback.{html,css,mjs}` 同步至 `public/`。三文件一起更新，逐字节比对后构建。Chrome 演练使用 wave-engine 的 `tests/test_feedback_confirmation.py`，把 `WAVE_FEEDBACK_ASSETS` 指向构建输出目录。此页面不接管移动派单。

跨节点反馈先导入责任节点的 local-review 核对单，核对观察编号、事项、动作、轮次和依据后再保存草稿。页面展示内容尚未验签，过期或已换轮时须重新核对。只有独立操作端能验签和请求本人确认。未绑定版本的普通意见仅供讨论。
