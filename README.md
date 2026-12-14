# Vue 3 + Vite

This template should help get you started developing with Vue 3 in Vite. The template uses Vue 3 `<script setup>` SFCs, check out the [script setup docs](https://v3.vuejs.org/api/sfc-script-setup.html#sfc-script-setup) to learn more.

Learn more about IDE Support for Vue in the [Vue Docs Scaling up Guide](https://vuejs.org/guide/scaling-up/tooling.html#ide-support).

## 人工介入

设置页和仓库列表均可打开 `feedback.html`，无需 GitHub 或 Gitee Token。它是独立的本地文件页面，不能派单、发稿或写入仓库。意见可先导出为无授权草稿。隔离确认需使用预先登记的专用 HTTPS 来源与设备，从独立渠道取得确认单摘要，核对单次动作和稿件版本，签名后通过受控渠道交回写入端。不要在多项目共享域部署正式签名入口。

页面由 wave-engine 的 `console/static/feedback.{html,css,mjs}` 同步至 `public/`。三文件一起更新，逐字节比对后构建。Chrome 演练使用 wave-engine 的 `tests/test_feedback_confirmation.py`，把 `WAVE_FEEDBACK_ASSETS` 指向构建输出目录。此页面不接管移动派单。
