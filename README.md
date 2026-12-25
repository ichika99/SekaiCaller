# SekaiCaller

[SekaiCaller](https://sekaicaller.ichika.cc/) 是《世界计划》（Project SEKAI）的在线应援练习站，播放歌曲时同步显示歌词、动作和喊词。

## 本地开发与调试

推荐使用 Node.js 24。在仓库根目录首次运行 `npm ci` 安装依赖，再按需启动服务。

| 用途 | 命令 | 本地地址 |
| --- | --- | --- |
| 开发站点 | `npm run dev` | [首页](http://127.0.0.1:4174/) · [直接调试《アイムマイン》](http://127.0.0.1:4174/#song/pjsk-368) |
| 修改已有谱面 | `npm run editor` | [调谱台](http://127.0.0.1:4175/) |
| 预览构建产物 | `npm run preview` | [预览站](http://127.0.0.1:4184/)（先运行 `npm test`） |

- Vue 3 + TypeScript 页面在 [src/views/](src/views/)，共享组件在 [src/components/](src/components/)，播放同步逻辑在 [src/player.ts](src/player.ts)。
- 曲库、谱面和界面词条分别在 [source/catalog.json](source/catalog.json)、[source/tracks/](source/tracks/) 和 [source/locales/](source/locales/)。保存后开发站会自动刷新。编译失败时页面保留上次成功的数据，查看终端报错并修正后再保存。
- 本机缺少录音时，开发站和预览站按需分段读取，调谱台会自动下载并校验所选全曲，保存到 `assets/`。

## 修改已有谱面

1. 运行 `npm run editor`，选曲后点击波形或歌词定位。选中事件，点「循环试听」，需要时降速。
2. 拖动色块平移整段，拖两侧手柄调整起止时间，拖圆点微调单个落点。要新增事件，先定位播放头，再点「加手势」或「加喊词」。
3. 填写修订说明，点「保存修订」。调谱台只写该曲的 `review.json`，保留初稿。另开终端运行 `npm run dev`，在 `/#song/pjsk-<游戏ID>` 复听改动处和前后衔接。

更多操作见[手工调谱](docs/07-maintenance.md#手工调谱)。多人复核可用 [Excel 核验表](docs/Call本人工核验.xlsx)，详见[填写说明](docs/04-callbook.md#人工核验表)。

## 新曲制谱

先读[制谱规范](docs/04-callbook.md)，按[《アイムマイン》的目录结构](source/tracks/pjsk-368_アイムマイン/)准备源文件。

1. 在曲库登记 `pjsk-<游戏ID>`，按[素材规范](docs/03-assets.md)准备封面、最终全曲和同版歌词。录音放在 `assets/<编号_原题>.m4a`。
2. 在 `source/tracks/<编号_原题>/` 编写逐行歌词 `lyrics.lrc` 和初稿 `blind.json`。对照最终 M4A 分别标定歌词和动作时间。
3. 冻结初稿，将 UTF-8 文本的换行统一为 LF，计算 SHA-256 并填入 `review.json` 的 `draftSha256`。复核改动写入[修订单](docs/07-maintenance.md#单曲文件和来源)，来源按[模板](docs/templates/references.json)记入 `references.json`。
4. 文件齐备后，用 `npm run assets:info -- pjsk-368`（替换为目标编号）读取录音信息。将编号、文件名、时长、字节数和 SHA-256 登记到 [source/site.json](source/site.json) 的 `tracks`，启用练习。

## 提交前检查

- 新谱或换源抽查首个动作、最复杂的段落和结尾。页面改动检查桌面和手机布局。
- 每批改动运行一次 `npm test`，执行类型检查、静态构建、内容校验和自动化测试。
- 新增或替换录音时，推送前按[录音同步说明](docs/08-media.md)核验并上传。不要提交 M4A，也不要手改 `.generated/` 或 `dist/`。
