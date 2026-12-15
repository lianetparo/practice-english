# Practice English 维护说明

| 分支 | 用途 | 没有缓存时的翻译顺序 |
| --- | --- | --- |
| main | 待发布的稳定源码 | 微软 → MyMemory → Google |
| dev | 开发和测试共享功能 | 同 main |
| personal | 个人使用的版本 | Google → 微软 → MyMemory |

## 修改与验证

1. 共享功能从 dev 开发。仅供个人使用的改动在 personal 上完成。不要将 personal 整个合入 main。
2. 更新 src/app.ts 后运行 npm run build 和 node build-preview.mjs，同步网页和单文件预览。
3. 运行 npm test、node tests/translation.cjs 和 npm run ui。后两项分别检查翻译顺序和浏览器交互。记录尚未完成的实机验证。
4. 生成 Mac 测试版供维护者试用。确认后合入 main，同步共享改动到 personal 并复核两个分支的翻译顺序。版本变化记录在 CHANGELOG.md。
5. 发布流程见 packaging/RELEASE.md。仓库公开和正式发布 Release 均需维护者明确确认。

## 隐私

私有仓库一旦公开，所有分支和历史提交都可能被访问。公开前复核全部分支与历史。personal 只保存代码差异，禁止提交录音、学习记录、密钥、个人链接和本机环境。
