# SekaiCaller

[SekaiCaller](https://sekaicaller.ichika.cc/) 是一个在线应援练习站，收录《世界计划》（Project SEKAI）部分歌曲的 Call 本，以演唱会曲目为主。播放歌曲时，页面同步显示歌词、应援动作和喊词。

首页开场用 VIRTUAL SINGER 和五个原创团队的应援色组成六条光带。光带合拢后向两侧拉开，露出「みんなで Wonderhoy！」主视觉。按 Esc 可提前进入首页。

点击团队 Logo 切换立绘与推荐歌曲，点「去选曲」进入[曲库](https://sekaicaller.ichika.cc/#catalog)。推荐练习下方的演唱会卡片可直达对应场次的曲单，点「全部演唱会」可浏览[所有场次](https://sekaicaller.ichika.cc/#live)。

点左上角站标返回首页。站内返回、直接打开其他页面或系统已开启「减少动态效果」时，均跳过开场。导航和开场的站标、首页标题都跟随站内选定的明暗主题。

在「应援教学」的「基础动作四拍示范」中，点「播放」跟着高亮列练习四拍动作，点「暂停」停在当前拍。

Call 本里，「跟唱」和「回应」都用红色标识。看到音符就跟唱画下划线的歌词，看到回箭头就喊标出的回应词。

曲库的 322 首游戏歌曲均已配齐 Call 本。其中 [16 首采用其他《世界计划》演唱阵容](docs/03-assets.md#现场演唱版与收录计划)，包括 10 首 CONNECT LIVE 跨团版和 6 首感谢祭声优现场版。

[Sekai Symphony](docs/03-assets.md#sekai-symphony) 2021–2026 年的 20 场歌单收录 131 首游戏歌曲，[CONNECT LIVE](docs/03-assets.md#connect-live) 收录 212 首。各场共用站内全曲，现场的编曲、阵容和长度可能不同。

## 本地开发与调试

项目使用 Vue 3、TypeScript 和 Vite。推荐使用 Node.js 24，在仓库根目录运行以下命令。

```sh
npm ci
npm run dev
```

打开 [http://127.0.0.1:4174/](http://127.0.0.1:4174/) 调试。前端代码在 `src/`，曲库、谱面和语言配置在 `source/`。本地缺少录音时，开发站会按需在线读取，无需提前下载全曲。

运行 `npm test` 执行类型检查、生产构建和内容校验。通过后可用 `npm run preview` [预览构建结果](http://127.0.0.1:4184/)。

## 本地制谱台

运行 `npm run editor`，打开 [Call 调谱台](http://127.0.0.1:4175/)。选曲后可点击波形或歌词定位，降速或循环试听，添加手势和喊词，拖动调整起止时间和单个落点。

如果本地缺少所选歌曲的录音，调谱台会自动下载并校验。点击「保存修订」只会更新该曲的 `review.json`，保留初稿。

[制谱指南](docs/04-callbook.md) · [调谱台操作说明](docs/07-maintenance.md#手工调谱) · [录音同步](docs/08-media.md)

本站的 **PPPH** 是收棒拖声，再上击喊 Hai。每轮记录起声和上击两个时间点。Vocaloid 应援手册中的 P 可用来定位乐段，具体拍点按本站录音核准。详见[带喊与动作](docs/04-callbook.md#先听带喊再选动作)。
