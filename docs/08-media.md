# 08　录音同步与 R2 发布

[返回总览](../README.md) · [资产管理](03-assets.md) · [维护说明](07-maintenance.md)

## 日常使用

Git 跟踪录音清单、封面、歌词、谱面和参考记录。正式 M4A 保留在本机 `assets/`，由 Git 忽略，线上存放在 Cloudflare R2。只改页面或谱面时无需下载全库。所有命令都在仓库根目录运行，推荐 Node.js 24。

本地开发站 `npm run dev`、构建预览 `npm run preview` 和调谱台 `npm run editor` 优先读取本地全曲。缺失时按需从 `https://sekaicaller.pages.dev/audio/` 读取，无需令牌。开发站和预览只转发播放所需分段。调谱台自动下载当前歌曲，核对字节数、时长和 SHA-256 后写入 `assets/`，重启后仍可离线使用。

调谱台和 `assets:pull` 共用安全写入逻辑，需要支持硬链接的文件系统。下载期间若出现同名文件，保留已有文件并提示冲突。调谱台还会在写入前复查清单，避免将已换源的旧版本存入本机。检查失败时可重试，不影响保存谱面修订。

| 任务 | 命令 |
| --- | --- |
| 盘点本地录音，列出缺失、冲突和未登记文件 | `npm run assets:status` |
| 下载一首已发布的全曲 | `npm run assets:pull -- pjsk-368` |
| 补齐全库缺失录音 | `npm run assets:pull` |
| 核验本地录音的字节数、时长及 SHA-256，省略编号检查全库 | `npm run assets:verify -- pjsk-368` |
| 读取最终录音的清单字段 | `npm run assets:info -- pjsk-368` |
| 已登记曲目换音源后，只更新这首的录音字段 | `npm run assets:info -- pjsk-368 --write` |
| 检查指定音源首尾分段 | `npm run assets:check-remote -- pjsk-368` |
| 逐首回读完整音频并检查摘要 | `npm run assets:check-remote -- --full` |
| 成员将指定版本送入私有暂存区 | `npm run assets:push -- pjsk-368` |

`pull` 跳过已匹配的文件。遇到本地冲突请先备份到仓库外再处理。`pull` 和 `check-remote` 默认使用上述站点。可用环境变量 `R2_PUBLIC_URL` 指定其他 HTTPS 根地址，仅影响远端读取，本地预览仍优先使用已有文件。

## 新增或替换录音

1. 按[资产规则](03-assets.md)将最终全曲放到 `assets/<编号_原题>.m4a`，单曲不超过 32 MiB。用 `assets:info` 读取文件名、时长、字节数和 SHA-256。新歌在录音、封面、同版歌词和谱面齐备后登记到 `source/site.json` 的 `tracks`，换源可用 `--write` 更新已有条目并复核歌词与动作定时。
2. 每批执行一次 `npm test`。它默认构建 Cloudflare Pages 静态包，校验清单和本地已有录音。缺少其他已发布的全曲不影响构建。
3. 设置上传服务地址 `R2_WORKER_URL`，按下表选择一种上传方式。可同时指定多个编号。命令核验清单和本地文件，只处理已登记的曲目。
4. 上传成功后提交清单、封面、歌词、谱面和参考记录，推送至 `main`。GitHub Actions 核验录音并发布网站。只改谱面或页面可跳过上传。

| 上传方式 | 所需环境变量（另需 `R2_WORKER_URL`） | 示例命令 |
| --- | --- | --- |
| 管理员直接补齐正式桶并核验，音频地址立即可用 | `R2_PUBLISH_TOKEN` 和 `R2_PUBLIC_URL=https://sekaicaller.pages.dev` | `npm run assets:publish -- pjsk-368` |
| 成员上传到暂存桶，正式发布由 Actions 完成 | `R2_UPLOAD_TOKEN`，须先在 Worker 配置 `UPLOAD_TOKENS` | `npm run assets:push -- pjsk-368` |

GitHub 环境中的 Secret 只供工作流使用。本机上传需在受信任的终端单独注入凭证。仅开发、播放、下载或校验公开录音时无需上传凭证。

## 同域播放

[Cloudflare Pages 站点](https://sekaicaller.pages.dev/) 的播放地址为 `/audio/<完整 SHA-256>/<编码后的原文件名>`。换源后地址随摘要变化。静态包 `dist/` 不含 M4A，线上播放还需要 `functions/audio/[[path]].js`。根目录的 `wrangler.jsonc` 将正式桶 `sekaicaller-audio` 绑定为 `AUDIO`。函数核验路径、对象摘要和类型，支持 GET、HEAD 和单段 Range。

独立的 `sekaicaller-media` Worker 负责写入，配置在 `cloud/wrangler.jsonc`。成员只能写入暂存桶 `sekaicaller-inbox`。两个桶均保持私有，无需公开 `r2.dev` 或绑定媒体域名。已发布歌曲的同域链接可公开下载。

## 上传与权限

- 管理员用 `npx wrangler deploy --config cloud/wrangler.jsonc` 更新上传服务。通过 `npx wrangler secret put PUBLISH_TOKEN --config cloud/wrangler.jsonc` 交互设置或轮换发布令牌。轮换后同步更新受保护的 GitHub 环境。
- 开通暂存上传时，通过 `npx wrangler secret put UPLOAD_TOKENS --config cloud/wrangler.jsonc` 写入成员名到令牌的 JSON 对象。每人设置自己的 `R2_UPLOAD_TOKEN`，建议用 32 个随机字节转成 64 位十六进制。成员令牌互不重复，与发布令牌分开。令牌不会自动过期，离组时移除成员并更新 Secret。暂存桶建议定期清理。
- 上传命令从环境读取 `R2_WORKER_URL` 及个人 `R2_UPLOAD_TOKEN` 或发布专用 `R2_PUBLISH_TOKEN`。禁止将密钥放入站点清单、仓库、命令参数、聊天或 `VITE_` 变量。公开域名和上传主机必须分开。不要用控制台直接上传正式文件，缺失 SHA-256 元数据的对象无法播放。

## GitHub Actions 发布

只有 `main` 通过[发布工作流](../.github/workflows/pages.yml)部署到 Cloudflare Pages 项目 `sekaicaller`。不再发布 GitHub Pages，也无需仓库变量切换发布目标。保护 `main` 和 `media-production` 环境，限制可运行的分支和审批人。沿用该环境的四项配置。

| 位置 | 名称 | 内容 |
| --- | --- | --- |
| `media-production` 环境 Secret | `R2_PUBLISH_TOKEN` | 对应 Worker 的 `PUBLISH_TOKEN` |
| 同一环境的 Variable | `R2_WORKER_URL` | 上传服务的 HTTPS 根地址 |
| 同一环境的 Secret | `CLOUDFLARE_ACCOUNT_ID` | 该 Pages 项目所在的账号 ID |
| 同一环境的 Secret | `CLOUDFLARE_API_TOKEN` | 只允许编辑目标账号的 Cloudflare Pages |

构建通过后，发布作业按清单检查正式桶。缺少的对象从暂存桶按摘要取回，核验通过后才写入正式桶，不覆盖或删除旧对象。若缺少暂存文件，补传对应版本后重跑工作流。录音校验通过后才部署静态包和读取函数。

- 每次检查所有曲目的正式对象元数据和公开地址首尾各 1 KiB 的 HTTP 206 响应。
- 与上次通过校验的清单相比，新增、录音字段变化或本次补传的曲目还会整曲回读，核对字节数、时长及 SHA-256。首次运行或没有可用的清单缓存时全量回读。
- 手动运行工作流时勾选 `full` 可强制全量回读。只需核验线上文件时可在本地运行 `npm run assets:check-remote -- --full`。

## 域名与恢复

绑定自定义域名时先在 Pages 项目中添加 `sekaicaller.ichika.cc`，再到腾讯云将 `sekaicaller` 这条 CNAME 指向 `sekaicaller.pages.dev`。工作流不会更改 DNS。

如需恢复旧录音，将清单和谱面一并还原到匹配的版本，再经 `main` 发布。撤下曲目不会删除历史对象。如需停止对外提供，另行处理 R2 对象、缓存和公开副本。

管理员在受信任的维护环境补齐正式桶时，须显式设置 `R2_PUBLIC_URL`、`R2_WORKER_URL` 和 `R2_PUBLISH_TOKEN`。`npm run assets:publish -- --full` 会补齐缺失对象并全量回读。重建空桶且读取服务尚未上线时，`npm run assets:sync` 可从已校验的本地全曲同步到 R2，跳过公开回读。恢复读取服务后再执行完整校验。

[Pages 自定义域名](https://developers.cloudflare.com/pages/configuration/custom-domains/) · [Pages 绑定](https://developers.cloudflare.com/pages/functions/bindings/) · [Worker 密钥](https://developers.cloudflare.com/workers/configuration/secrets/) · [GitHub 部署环境](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)
