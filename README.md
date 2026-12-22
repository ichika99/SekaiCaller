# SekaiCaller

SekaiCaller 是一个《世界计划》（Project SEKAI）演唱会应援练习站。从曲库或演唱会曲单找到可练习的歌曲，打开 Call 本，就能跟着同步歌词练习挥棒、拍手和喊词。切到其他页面，底部的迷你播放器可以继续放歌，也可以关闭「切页续播」让歌曲自动暂停。

[演唱会](https://sekaicaller.ichika.cc/#live)可按系列和年份筛选。宽屏可并排对照场次，手机上按日期逐行浏览。COLORFUL LIVE 按届、Unit Fan Meeting 按组合、游戏内 CONNECT LIVE 按主题展示封面。交响乐（2021–2026）和感谢祭（2–6 周年）每年一张卡，分别按城市和日期选曲单。

进入曲单后可切换同届场次、搜索歌名、查看安可和[曲单出处](source/catalog-notes.md)。CONNECT LIVE 收录 2022–2026 年 16 个主题的 20 份曲单，同一天共用曲单的开演时间列在详情里。带「练习」标记的歌曲已有可用的 Call 本。

[在线站点](https://sekaicaller.ichika.cc/) · [资产管理](docs/03-assets.md) · [制谱指南](docs/04-callbook.md) · [维护说明](docs/07-maintenance.md)

## 开发与预览

站点使用 Vue 3、TypeScript 和 Vite。推荐 Node.js 24。首次克隆后运行 `npm ci`，再用 `npm run dev`（或 `npm start`）启动开发服务，默认地址为 [127.0.0.1:4174](http://127.0.0.1:4174/)。

- `src/` 保存页面、组件、播放器和样式。歌曲、谱面和语言配置仍在 `source/`，音频和封面在 `assets/`。
- 开发服务在内存中生成公开数据，按请求读取已登记的素材。修改单曲只重编对应谱面，换录音后请运行 `npm test` 核对摘要和时长。
- `npm test` 执行类型检查、生产构建和内容校验。运行 `npm run preview` 可预览生成的静态站点。
- 部署只上传 `dist/` 的内容。站点支持子目录托管，线上无需 Node.js 服务。

## 使用 Call 本

使用「仅可练」筛选已配备全曲的 Call 本，其他歌曲显示「待补」。当前九十四首歌共用同一套页面和播放器。

打开歌词栏右侧的「罗马音」，就能在日语歌词上方按词查看读音。点注音或原文都能跳到对应的一句。开关默认关闭，浏览器会记住选择，换歌后仍然生效。读音由词典生成，部分词已人工校正，特殊唱法以录音为准。

在曲库的「全部应援」下拉框里，可以按「发声」（跟唱、回应）、「PPPH」（PPPH、警报）或「动作」（振付、雨刷、拍手、自定义）筛歌。每首歌可同时属于多类，Call 本的歌曲信息下方会显示这首歌包含的所有大类。

| 曲名 | 演唱 | 站内路径 |
| --- | --- | --- |
| アイムマイン | VIRTUAL SINGER | `#song/pjsk-368` |
| アイドル新鋭隊 | MORE MORE JUMP！ × 初音ミク | `#song/pjsk-57` |
| その音が鳴るなら | Leo/need × 巡音ルカ | `#song/pjsk-546` |
| オーダーメイド | Leo/need × 巡音ルカ | `#song/pjsk-196` |
| モア！ジャンプ！モア！ | MORE MORE JUMP！ × 初音ミク | `#song/pjsk-99` |
| Connecting | VIRTUAL SINGER | `#song/pjsk-619` |
| D/N/A | 25時、ナイトコードで。 × 鏡音リン | `#song/pjsk-596` |
| ハローセカイ | 初音ミク | `#song/pjsk-578` |
| キラー | MORE MORE JUMP！ × 鏡音リン | `#song/pjsk-474` |
| ペンタトニック | 星乃一歌、花里みのり、小豆沢こはね、天馬司、宵崎奏、初音ミク | `#song/pjsk-585` |
| エメラルド | 星乃一歌、花里みのり、小豆沢こはね、天馬司、宵崎奏、初音ミク | `#song/pjsk-730` |
| ステラ | Leo/need × 初音ミク | `#song/pjsk-64` |
| アンチサイノウ | 桃井愛莉、東雲彰人、草薙寧々、東雲絵名、MEIKO | `#song/pjsk-788` |
| 限りなく灰色へ | 25時、ナイトコードで。 × 鏡音リン | `#song/pjsk-90` |
| 正解 | Vivid BAD SQUAD × 鏡音リン | `#song/pjsk-804` |
| スター | Leo/need × MEIKO | `#song/pjsk-570` |
| needLe | Leo/need × 初音ミク | `#song/pjsk-63` |
| Worlders | Leo/need、MORE MORE JUMP！、Vivid BAD SQUAD、ワンダーランズ×ショウタイム、25時、ナイトコードで。、VIRTUAL SINGER | `#song/pjsk-579` |
| FUN!! | MORE MORE JUMP！ | `#song/pjsk-575` |
| SToRY | Leo/need | `#song/pjsk-574` |
| アクセラレイト | Vivid BAD SQUAD × 巡音ルカ | `#song/pjsk-583` |
| 春嵐 | Vivid BAD SQUAD × MEIKO | `#song/pjsk-392` |
| JUMPIN’ OVER ! | MORE MORE JUMP！ × 初音ミク | `#song/pjsk-422` |
| フィラメントフィーバー | ワンダーランズ×ショウタイム × MEIKO | `#song/pjsk-397` |
| 虚無さん | 25時、ナイトコードで。 × 鏡音レン | `#song/pjsk-540` |
| 熱異常 | 25時、ナイトコードで。 × KAITO | `#song/pjsk-451` |
| Be The MUSIC! | VIRTUAL SINGER | `#song/pjsk-336` |
| 虚ろを扇ぐ | Vivid BAD SQUAD × KAITO | `#song/pjsk-280` |
| ザムザ | 25時、ナイトコードで。 × KAITO | `#song/pjsk-300` |
| レグルス | Leo/need × KAITO | `#song/pjsk-423` |
| にっこり^^調査隊のテーマ | ワンダーランズ×ショウタイム × 初音ミク | `#song/pjsk-178` |
| Sympathy | Leo/need × 初音ミク | `#song/pjsk-605` |
| サイバーパンクデッドボーイ | ワンダーランズ×ショウタイム × 鏡音リン | `#song/pjsk-452` |
| ULTRA C | Vivid BAD SQUAD × 初音ミク | `#song/pjsk-471` |
| ラヴィ | 25時、ナイトコードで。 × 鏡音レン | `#song/pjsk-723` |
| ワールドワイドワンダー | MORE MORE JUMP！ × KAITO | `#song/pjsk-193` |
| 私は、私達は | MORE MORE JUMP！ × 鏡音レン | `#song/pjsk-287` |
| ももいろの鍵 | MORE MORE JUMP！ × 巡音ルカ | `#song/pjsk-308` |
| Supernova | MORE MORE JUMP！ × KAITO | `#song/pjsk-457` |
| Gimme more! | MORE MORE JUMP！ × 初音ミク | `#song/pjsk-756` |
| シネマ | Vivid BAD SQUAD × KAITO | `#song/pjsk-126` |
| Beat Eater | Vivid BAD SQUAD × 鏡音レン | `#song/pjsk-156` |
| CRASH THE PARTY | Vivid BAD SQUAD × 巡音ルカ | `#song/pjsk-679` |
| メタモリボン | MORE MORE JUMP！ × 鏡音リン | `#song/pjsk-209` |
| Ready Steady | Vivid BAD SQUAD × 初音ミク | `#song/pjsk-54` |
| ジャックポットサッドガール | 25時、ナイトコードで。 × 初音ミク | `#song/pjsk-62` |
| ロウワー | 25時、ナイトコードで。 × MEIKO | `#song/pjsk-187` |
| 幸福刑 | 25時、ナイトコードで。 × MEIKO | `#song/pjsk-630` |
| 悔やむと書いてミライ | 25時、ナイトコードで。 × 初音ミク | `#song/pjsk-60` |
| それでも僕らは歌うことをやめない | Leo/need × 鏡音レン | `#song/pjsk-524` |
| このまんまでいこう | Leo/need × 巡音ルカ | `#song/pjsk-642` |
| 花結び | Leo/need × 巡音ルカ | `#song/pjsk-695` |
| ファイター | Vivid BAD SQUAD × 鏡音レン | `#song/pjsk-684` |
| 人生 | VIRTUAL SINGER | `#song/pjsk-370` |
| 世界の歩き方 | 星乃一歌、桐谷遥、鳳えむ、宵崎奏、初音ミク | `#song/pjsk-739` |
| 旅に帰る | 望月穂波、日野森雫、小豆沢こはね、朝比奈まふゆ、巡音ルカ | `#song/pjsk-742` |
| 透明エレジー | Leo/need × 鏡音レン | `#song/pjsk-520` |
| 混沌ブギ | ワンダーランズ×ショウタイム × KAITO | `#song/pjsk-499` |
| アイリッド | ワンダーランズ×ショウタイム × 巡音ルカ | `#song/pjsk-560` |
| リアライズ | Vivid BAD SQUAD × 初音ミク | `#song/pjsk-356` |
| オーバーライド | MORE MORE JUMP！ × 鏡音リン | `#song/pjsk-521` |
| アンチユー | MORE MORE JUMP！ × 巡音ルカ | `#song/pjsk-582` |
| 余花にみとれて | 25時、ナイトコードで。 × MEIKO | `#song/pjsk-500` |
| キティ | 25時、ナイトコードで。 × 鏡音レン | `#song/pjsk-353` |
| Glory Steady Go! | ワンダーランズ×ショウタイム × 巡音ルカ | `#song/pjsk-166` |
| はぐ | MORE MORE JUMP！ × 鏡音レン | `#song/pjsk-429` |
| てらてら | Leo/need × 初音ミク | `#song/pjsk-257` |
| 天ノ弱 | Leo/need | `#song/pjsk-289` |
| Happy Halloween | MORE MORE JUMP！ × 鏡音リン | `#song/pjsk-172` |
| DAYBREAK FRONTLINE | Vivid BAD SQUAD × 初音ミク | `#song/pjsk-253` |
| Awake Now | Vivid BAD SQUAD × 初音ミク | `#song/pjsk-244` |
| ヘイヴン | Vivid BAD SQUAD × 鏡音レン | `#song/pjsk-508` |
| 私は雨 | 25時、ナイトコードで。 × 鏡音レン | `#song/pjsk-492` |
| 演劇 | 25時、ナイトコードで。 × 巡音ルカ | `#song/pjsk-345` |
| すれすれ | Leo/need × MEIKO | `#song/pjsk-442` |
| 星を繋ぐ | Leo/need × KAITO | `#song/pjsk-375` |
| イフ | MORE MORE JUMP！ × 初音ミク | `#song/pjsk-211` |
| はじまりの未来 | 初音ミク | `#song/pjsk-573` |
| ファイアダンス | Vivid BAD SQUAD | `#song/pjsk-576` |
| そこに在る、光。 | 25時、ナイトコードで。 | `#song/pjsk-564` |
| フュージョン | 鏡音レン × KAITO | `#song/pjsk-555` |
| 群青讃歌 | 星乃一歌、花里みのり、小豆沢こはね、天馬司、宵崎奏、初音ミク | `#song/pjsk-141` |
| Journey | 星乃一歌、花里みのり、小豆沢こはね、天馬司、宵崎奏、初音ミク | `#song/pjsk-235` |
| エゴイスト | Vivid BAD SQUAD × MEIKO | `#song/pjsk-299` |
| 夜もすがら君想ふ | Leo/need × 鏡音リン | `#song/pjsk-255` |
| Shadow Shadow | 25時、ナイトコードで。 × 鏡音レン | `#song/pjsk-476` |
| はしる! とおく! とどく! | MORE MORE JUMP！ × 初音ミク | `#song/pjsk-498` |
| フューエル | Vivid BAD SQUAD × KAITO | `#song/pjsk-478` |
| purpose | Leo/need × 鏡音リン | `#song/pjsk-383` |
| スマイル*シンフォニー | ワンダーランズ×ショウタイム | `#song/pjsk-577` |
| 青色絵具 | 日野森志歩、日野森雫、初音ミク | `#song/pjsk-232` |
| コスモスパイス | 天馬咲希、天馬司、初音ミク | `#song/pjsk-233` |
| NEO | 星乃一歌、花里みのり、小豆沢こはね、天馬司、宵崎奏、初音ミク | `#song/pjsk-366` |
| 熱風 | 星乃一歌、花里みのり、小豆沢こはね、天馬司、宵崎奏、初音ミク | `#song/pjsk-489` |

初次参加演唱会，可以先看[应援教学](https://sekaicaller.ichika.cc/#guide)。页面提供《世界计划》应援入门讲座的 YouTube 官方原片和 B 站转载，提供五种基础动作的四拍循环示范，介绍 13 类动作与发声，并附 COLORFUL LIVE 历届观演须知。本站的练习拍型供演前参考，现场以当场公告和台上引导为准。

点击段落或歌词可跳转，点击标记可提前进入要练的动作。段落按主歌 A1、预副歌 B1、副歌 C1 等音乐结构编号。五种基础应援显示在左侧时间下方。同一乐段内只在起手时写一次名称，后续看小图标。换手后恢复或进入新段时再标名。

- **前挥、快挥、里打、上升气流**只提示起止和换势，跟着音乐挥棒，不显示逐拍点，也不播放提示音。前挥先试第 1、3 拍，快挥缩小幅度每拍一次，里打在第 2、4 拍向前击出，上升气流随整句缓抬再放下。
- **里跳**每次上击配一声 Hai，看节奏条上的菱形点。快而节奏感强的前奏、间奏和尾奏可以安排里跳，即使录音里没有喊声也可以作为本站练习建议。
- **拍手、PPPH** 等看右侧色块和竖线，节奏条仍逐击提示。开启系统的「减少动态效果」后，落点照常移动和高亮，击拍时不放大。雨刷跟台上换向。跟唱只唱划线部分，回应按亮起的音节读。同一回应连续重复七次以上时合并显示次数。

点击 Call 本播放器的波形按钮，打开「应援设置」。13 类标记可分别显示或隐藏，有提示音的类型可单独开关和试听。隐藏后立即静音，再次显示沿用原音效选择。设置保存在当前浏览器，所有歌曲共用。里跳和 PPPH 使用较轻的提示人声。警报默认隐藏，打开后仅显示逐拍喊词。

练《アイドル新鋭隊》时，可以先从「过门 1」听六声「ハイ」，每声配一次里跳。再跳到「主歌 A1」或「预副歌 B1」练 PPPH。这首在第 1 拍、第 2 拍后半和第 3 拍各拍一下，第 4 拍上击喊 Hai。里跳和 PPPH 上击自带 Hai，不另标回应。成员介绍保持前挥，节奏条提示点名回应。

练《キラー》时，主歌开头第 2 拍连拍两下，第 4 拍再拍一下。第一轮拍 8 组，到「わかるでしょ」收手。第二轮拍 6 组，在「選択肢のスタンピード」前收手。两轮换好棒后都接前挥。前两轮副歌从头小幅快挥，末副歌先隔拍前挥，到「歩いてきた」再加快。[快挥和拍手的判断方法](docs/04-callbook.md#分辨快挥和拍手)

练《キティ》时，过门和两次间奏分别跟 15、15、14 声 Hai。两轮副歌唱到「旋律」时继续快挥，尾奏上击 8 次后换快挥。练《ペンタトニック》时，听到英文数词再开始快挥，跟着回应点数到五。具体次数是本站练习编排。详见[制谱判断示例](docs/04-callbook.md#先听带喊再选动作)。

练《その音が鳴るなら》时，先试前奏的里跳，进主歌换前挥。两次短拍手都可以数成「啪啪—啪，啪啪—啪」。主歌 A2 连做七组「啪啪—啪」，共 21 掌。参见[全曲复核示例](docs/04-callbook.md#从一首歌复核全曲)。

练《FUN!!》时，先从「尾声合唱」听两次「うー」，每次拖声后跟三声「はい」，每声配一次前挥，连续三击要加快。第一轮接着数「1, 2, 3」，第二轮换词，省去数拍。练《Worlders》时，在「合唱间奏」跟八次「Oh yeah」，「尾声合唱」等长音结束再跟四次。

### COLORFUL LIVE 5th · Frontier 东京昼场与夜场

东京昼场和夜场各 24 首，含安可，均可练习。两场共用的《透明エレジー》《混沌ブギ》《オーバーライド》采用同阵容的 [5th 大阪夜场完整现场版](docs/03-assets.md#frontier-东京昼场与夜场)，台词和前奏时长以练习录音为准。

练《オーバーライド》时，前奏和第一次间奏各跟台上喊四声「ハイ」，每声上击一次。练《Glory Steady Go!》时，第一轮答「歌いたい」，第二轮答「踊りたい」，末轮等主唱拖腔结束，听到「もっと？」再接。

练《JUMPIN’ OVER !》时，副歌三组双掌按「慢、快、慢」练，第二组间距只有前一组的一半。练《Be The MUSIC!》时，听「Brand new song!」下面的四声「ハイ」，每声上击一次，第二轮接「WAO!」。这些手势是本站练习编排。

### 世界计划感谢祭 5th · Anniversary · DAY 1 / DAY 2

2025 年 10 月 18 日、19 日各 24 首，各有 23 首可练。每天的 4 首安可均已收录，串烧按单曲全长分别练习。DAY 1 第 3 首《失敗作少女》和 DAY 2 第 5 首《東京サマーセッション》待补，详见[练习版本与发行计划](docs/03-assets.md#世界计划感谢祭-5th)。

练《Journey》时，两轮预副歌各拍六掌，唱到「だって叶えたいもん」时已经换回前挥。练《はしる! とおく! とどく!》时，前两轮各接三次「ワン・モア！」，末副歌先接一次，等下一段唱完再接三次。这些是按完整录音编排的练习建议。

### 世界计划感谢祭 6th · Anniversary · DAY 2

34 首中有 31 首可练。练习采用各曲发行版或完整 MV 的演唱阵容与时长，现场独唱、串烧和短版的时间可能不同。第 1 首《ルマ》、第 3 首《ロケットサイダー》和第 4 首《Surges》待补，详见[发行计划](docs/03-assets.md#世界计划感谢祭-6th-day-2)。

练《世界の歩き方》时，在两处过门和尾声听两声相隔 0.24 秒的拍手，先收棒再拍。练《ファイター》时，等「共に進め」唱完，听过吉他短句再接「Foo!」。这些是本站按录音整理的练习建议。

## 查找歌曲文件

在项目里按原曲名或 `pjsk-` 加游戏编号搜索即可。例如《アイムマイン》的[谱面目录](source/tracks/pjsk-368_アイムマイン/)、[全曲](assets/pjsk-368_アイムマイン.m4a)和[封面](assets/covers/pjsk-368_アイムマイン.webp)共用 `pjsk-368_アイムマイン`。站内链接只用编号，旧的 `#song` 仍能进入默认曲目。

## 手工调谱

运行 `npm run editor`，打开本机的 [Call 调谱台](http://127.0.0.1:4175/)。选曲后，点击波形或歌词定位；点中一个 Call 可循环试听。拖色块平移整段，拖边缘调起止，前挥、快挥、里打和上升气流在「动作区间」调起止，里跳、拍手等可拖圆点调单个落点。也可用方向键按选定的毫秒步长微调。调谱台会检查同句手势冲突，警报同时占用手部和声部。

制谱时默认不添加「特别说明」。只有项目负责人明确要求时才填写。调谱台保留 Markdown 编辑和预览，留空时练习页不显示说明栏。

点「保存修订」写入该曲的 `review.json`，保留冻结初稿和来源。调谱台下方可展开「参考来源」和「已保存的修订」对照查看，制作依据只在本机调谱台显示。操作与保存规则见[手工调谱说明](docs/07-maintenance.md#手工调谱)。

## 制谱与发布

项目负责人已确认所有歌曲资源获准用于本站的非商用用途。制谱时自行在线获取缺少的素材并核对版本，每首完成时只留一份简短的[来源记录](docs/templates/references.json)。新谱抽查首个动作、复杂段和结尾，局部修订只查改动处。每批统一运行一次 `npm test`。要求提交改动时，默认推送到 `main` 触发 GitHub Pages 发布，无需等待或检查部署状态。详见[维护说明](docs/07-maintenance.md)。
