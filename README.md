# SekaiCaller

SekaiCaller 是一个《世界计划》（Project SEKAI）演唱会应援练习站。从曲库或演唱会曲单找到可练习的歌曲，打开 Call 本，就能跟着同步歌词练习挥棒、拍手和喊词。切到其他页面，底部的迷你播放器可以继续放歌，也可以关闭「切页续播」让歌曲自动暂停。

[演唱会](https://sekaicaller.ichika.cc/#live)可按系列和年份筛选。宽屏可并排对照场次，手机上按日期逐行浏览。COLORFUL LIVE 按届、Unit Fan Meeting 按组合、游戏内 CONNECT LIVE 按主题展示封面。交响乐（2021–2026）和感谢祭（2–6 周年）每年一张卡，分别按城市和日期选曲单。

进入曲单后可切换同届场次、搜索歌名、查看安可和[曲单出处](source/catalog-notes.md)。CONNECT LIVE 收录 2022–2026 年 16 个主题的 20 份曲单，同一天共用曲单的开演时间列在详情里。带「练习」标记的歌曲已有可用的 Call 本。

[在线站点](https://sekaicaller.ichika.cc/) · [资产管理](docs/03-assets.md) · [制谱指南](docs/04-callbook.md) · [维护说明](docs/07-maintenance.md)

## 开发与预览

站点使用 Vue 3、TypeScript 和 Vite。推荐 Node.js 24。首次克隆后运行 `npm ci`，再用 `npm run dev`（或 `npm start`）启动开发服务，默认地址为 [127.0.0.1:4174](http://127.0.0.1:4174/)。

- `src/` 保存页面、组件、播放器和样式，`source/` 保存曲库、谱面和语言配置，`assets/` 存放封面、提示音和本机全曲。
- 首次克隆无需下载全库或配置令牌。缺少本机 M4A 时，开发站和 `npm run preview` 通过 Cloudflare Pages 分段读取已发布的录音，调谱台自动下载当前全曲，核验后保存到 `assets/`。重启后可离线使用。
- `npm test` 执行类型检查、生产构建和内容校验，并核对本地已有录音。随后可运行 `npm run preview` 预览。静态包不含全曲，线上通过同域的 `/audio/` 读取音频。

## 录音同步与发布

日常用 `npm run assets:status` 查看本地缺失、冲突和未登记文件。用 `npm run assets:info -- pjsk-368` 读取单曲的时长、大小和 SHA-256。两条命令都可离线运行，不修改清单。

离线练习可用 `npm run assets:pull -- pjsk-368` 下载指定录音。全曲 M4A 由 Git 忽略。新增或换源时先更新清单、校验录音，再按[录音同步与发布](docs/08-media.md)上传对应版本，最后提交清单、封面和谱面等源文件。推送到 `main` 后，GitHub Actions 核验 R2 并发布到 Cloudflare Pages。

## 使用 Call 本

使用「仅可练」筛选已配备全曲的 Call 本，其他歌曲显示「待补」。当前 248 首歌共用同一套页面和播放器。

打开歌词栏右侧的「罗马音」，就能在日语歌词上方按词查看读音。点注音或原文都能跳到对应的一句。开关默认关闭，浏览器会记住选择，换歌后仍然生效。读音由词典生成，部分词已人工校正，特殊唱法以录音为准。

在曲库的「全部应援」下拉框里，可以按「发声」（跟唱、回应）、「PPPH」（PPPH、警报）或「动作」（振付、雨刷、拍手、自定义）筛歌。每首歌可同时属于多类，Call 本的歌曲信息下方会显示这首歌包含的所有大类。

下表列出部分练习曲的演唱阵容和站内路径。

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
| 携帯恋話 | 東雲絵名、暁山瑞希、初音ミク | `#song/pjsk-61` |
| Flyer! | Vivid BAD SQUAD × 鏡音レン | `#song/pjsk-182` |
| 流星のパルス | Leo/need × MEIKO | `#song/pjsk-173` |
| 「１」 | Leo/need × 巡音ルカ | `#song/pjsk-132` |
| トラフィック・ジャム | Vivid BAD SQUAD × 鏡音リン | `#song/pjsk-143` |
| ビターチョコデコレーション | 25時、ナイトコードで。 × 初音ミク | `#song/pjsk-129` |
| ヒバナ -Reloaded- | 星乃一歌、初音ミク | `#song/pjsk-6` |
| アイノマテリアル | MORE MORE JUMP！ × MEIKO | `#song/pjsk-144` |
| RAD DOGS | Vivid BAD SQUAD × 初音ミク | `#song/pjsk-101` |
| potatoになっていく | ワンダーランズ×ショウタイム × 初音ミク | `#song/pjsk-52` |
| トンデモワンダーズ | ワンダーランズ×ショウタイム × KAITO | `#song/pjsk-127` |
| どりーみんチュチュ | MORE MORE JUMP！ × 巡音ルカ | `#song/pjsk-123` |
| オルターエゴ | Vivid BAD SQUAD × 初音ミク | `#song/pjsk-167` |
| 神のまにまに | ワンダーランズ×ショウタイム × 初音ミク | `#song/pjsk-201` |
| ワーワーワールド | 花里みのり、小豆沢こはね、初音ミク | `#song/pjsk-77` |
| Peaky Peaky | Leo/need × KAITO | `#song/pjsk-207` |
| バグ | 25時、ナイトコードで。 × 鏡音レン | `#song/pjsk-248` |
| Calc. | 星乃一歌、日野森志歩、初音ミク | `#song/pjsk-243` |
| いーあるふぁんくらぶ | ワンダーランズ×ショウタイム × 鏡音リン | `#song/pjsk-174` |
| セカイ | 星乃一歌、天馬司、宵崎奏、初音ミク | `#song/pjsk-76` |
| Color of Drops | MORE MORE JUMP！ × 巡音ルカ | `#song/pjsk-89` |
| 下剋上 | Vivid BAD SQUAD × 鏡音リン | `#song/pjsk-373` |
| Booo! | MORE MORE JUMP！ × 鏡音リン | `#song/pjsk-320` |
| 気まぐれメルシィ | MORE MORE JUMP！ × 初音ミク | `#song/pjsk-281` |
| チルドレンレコード | Vivid BAD SQUAD × 鏡音レン | `#song/pjsk-136` |
| 脳内革命ガール | Vivid BAD SQUAD × 初音ミク | `#song/pjsk-344` |
| 月光 | Vivid BAD SQUAD × MEIKO | `#song/pjsk-239` |
| 悪魔の踊り方 | Vivid BAD SQUAD × 鏡音リン | `#song/pjsk-133` |
| ビバハピ | MORE MORE JUMP！ × 初音ミク | `#song/pjsk-11` |
| ショウタイム・ルーラー | ワンダーランズ×ショウタイム × 鏡音リン | `#song/pjsk-160` |
| 88☆彡 | ワンダーランズ×ショウタイム × KAITO | `#song/pjsk-224` |
| Iなんです | 25時、ナイトコードで。 × 初音ミク | `#song/pjsk-304` |
| エゴロック | ワンダーランズ×ショウタイム × 鏡音レン | `#song/pjsk-225` |
| 踊れオーケストラ | ワンダーランズ×ショウタイム × 巡音ルカ | `#song/pjsk-240` |
| アイロニ | 25時、ナイトコードで。 × 鏡音レン | `#song/pjsk-293` |
| フォニイ | 25時、ナイトコードで。 × MEIKO | `#song/pjsk-277` |
| ワンスアポンアドリーム | ワンダーランズ×ショウタイム × 鏡音レン | `#song/pjsk-105` |
| とても素敵な六月でした | 25時、ナイトコードで。 × 初音ミク | `#song/pjsk-340` |
| 太陽系デスコ | ワンダーランズ×ショウタイム × 初音ミク | `#song/pjsk-360` |
| シャンティ | Vivid BAD SQUAD × KAITO | `#song/pjsk-276` |
| エンヴィーベイビー | 25時、ナイトコードで。 × 鏡音リン | `#song/pjsk-402` |
| メランコリック | MORE MORE JUMP！ × 鏡音リン | `#song/pjsk-369` |
| グッバイ宣言 | ワンダーランズ×ショウタイム | `#song/pjsk-198` |
| 東京テディベア | Leo/need × 鏡音リン | `#song/pjsk-396` |
| エンパープル | 25時、ナイトコードで。 × 鏡音リン | `#song/pjsk-507` |
| Mr. Showtime | ワンダーランズ×ショウタイム × 巡音ルカ | `#song/pjsk-333` |
| 天使のクローバー | MORE MORE JUMP！ × 鏡音リン | `#song/pjsk-112` |
| ニジイロストーリーズ | 草薙寧々、神代類、MEIKO、KAITO | `#song/pjsk-103` |
| 君の夜をくれ | 25時、ナイトコードで。 × 巡音ルカ | `#song/pjsk-237` |
| きょうもハレバレ | ワンダーランズ×ショウタイム × 鏡音リン | `#song/pjsk-493` |
| 白い雪のプリンセスは | MORE MORE JUMP！ × 初音ミク | `#song/pjsk-355` |
| 命ばっかり | 25時、ナイトコードで。 × MEIKO | `#song/pjsk-352` |
| アトラクトライト | Leo/need × 鏡音レン | `#song/pjsk-321` |
| マーシャル・マキシマイザー | Vivid BAD SQUAD × 巡音ルカ | `#song/pjsk-410` |
| 箱庭のコラル | ワンダーランズ×ショウタイム × KAITO | `#song/pjsk-324` |
| アイディスマイル | 25時、ナイトコードで。 × MEIKO | `#song/pjsk-116` |
| Voices | Leo/need × 鏡音リン | `#song/pjsk-236` |
| パラソルサイダー | MORE MORE JUMP！ × 巡音ルカ | `#song/pjsk-264` |
| Flyway | Leo/need × 鏡音レン | `#song/pjsk-310` |
| モザイクロール (Reloaded) | Leo/need × KAITO | `#song/pjsk-477` |
| ぼくのかみさま | ワンダーランズ×ショウタイム × 鏡音レン | `#song/pjsk-548` |
| サヨナラ天国また来て地獄 | ワンダーランズ×ショウタイム × 初音ミク | `#song/pjsk-649` |
| セカイはまだ始まってすらいない | ワンダーランズ×ショウタイム × 初音ミク | `#song/pjsk-51` |
| 光線歌 | Vivid BAD SQUAD × 初音ミク | `#song/pjsk-634` |
| 星空オーケストラ | ワンダーランズ×ショウタイム × 巡音ルカ | `#song/pjsk-282` |
| ありのままのストーリーを | MORE MORE JUMP！ × KAITO | `#song/pjsk-635` |
| レム | 天馬咲希、青柳冬弥、神代類、暁山瑞希、KAITO | `#song/pjsk-765` |
| ドリーマーズビート | 日野森志歩、花里みのり、白石杏、天馬司、鏡音リン、鏡音レン | `#song/pjsk-743` |
| Just Be Friends | 小豆沢こはね、白石杏、巡音ルカ | `#song/pjsk-27` |
| ミラクルペイント | ワンダーランズ×ショウタイム × 初音ミク | `#song/pjsk-36` |
| フラジール | 東雲彰人、青柳冬弥 | `#song/pjsk-69` |
| メルティランドナイトメア | MORE MORE JUMP！ × 初音ミク | `#song/pjsk-70` |
| チュルリラ・チュルリラ・ダッダッダ！ | ワンダーランズ×ショウタイム | `#song/pjsk-88` |
| ドラマツルギー | 星乃一歌、初音ミク | `#song/pjsk-91` |
| ECHO | Vivid BAD SQUAD × 巡音ルカ | `#song/pjsk-100` |
| 千本桜 | VIRTUAL SINGER | `#song/pjsk-110` |
| カトラリー | 宵崎奏、朝比奈まふゆ、初音ミク | `#song/pjsk-111` |
| フロムトーキョー | Leo/need × 初音ミク | `#song/pjsk-130` |
| テレキャスタービーボーイ | ワンダーランズ×ショウタイム × 鏡音レン | `#song/pjsk-134` |
| ベノム | 東雲絵名、暁山瑞希 | `#song/pjsk-145` |
| 地球最後の告白を | 桐谷遥、日野森雫、巡音ルカ | `#song/pjsk-154` |
| STAGE OF SEKAI | Leo/need × 鏡音レン | `#song/pjsk-159` |
| フィクサー | 天馬司、神代類 | `#song/pjsk-183` |
| 心予報 | MORE MORE JUMP！ × 初音ミク | `#song/pjsk-188` |
| ノマド | 25時、ナイトコードで。 × 鏡音リン | `#song/pjsk-189` |
| 雨とペトラ | 東雲彰人、青柳冬弥、鏡音レン | `#song/pjsk-210` |
| ヴァンパイア | MORE MORE JUMP！ × 初音ミク | `#song/pjsk-213` |
| 街 | Vivid BAD SQUAD × 鏡音リン | `#song/pjsk-217` |
| メリュー | 宵崎奏、朝比奈まふゆ、初音ミク | `#song/pjsk-218` |
| エイリアンエイリアン | 鳳えむ、草薙寧々、初音ミク | `#song/pjsk-246` |
| the WALL | Leo/need × 初音ミク | `#song/pjsk-259` |
| 仮死化 | Vivid BAD SQUAD × MEIKO | `#song/pjsk-267` |
| ジェヘナ | 東雲絵名、暁山瑞希、初音ミク | `#song/pjsk-272` |
| Hello, Worker | Leo/need × 巡音ルカ | `#song/pjsk-286` |
| フェレス | 小豆沢こはね、白石杏、初音ミク、MEIKO | `#song/pjsk-291` |
| セツナトリップ | 花里みのり、桃井愛莉、鏡音リン | `#song/pjsk-354` |
| トワイライトライト | 25時、ナイトコードで。 × 初音ミク | `#song/pjsk-384` |
| 神っぽいな | 25時、ナイトコードで。 × 初音ミク | `#song/pjsk-385` |
| Beyond the way | Vivid BAD SQUAD × 初音ミク | `#song/pjsk-398` |
| blender | Vivid BAD SQUAD × MEIKO | `#song/pjsk-404` |
| MOTTO!!! | MORE MORE JUMP！ × 初音ミク | `#song/pjsk-405` |
| 世界を照らすテトラッド | ワンダーランズ×ショウタイム × 初音ミク | `#song/pjsk-411` |
| インテグラル | Leo/need × 初音ミク | `#song/pjsk-424` |
| 酔いどれ知らず | Vivid BAD SQUAD × MEIKO | `#song/pjsk-441` |
| 成敗いたAAAAAす！ | ワンダーランズ×ショウタイム × 巡音ルカ | `#song/pjsk-472` |
| ポッピンキャンディ☆フィーバー！ | MORE MORE JUMP！ × 鏡音リン | `#song/pjsk-494` |

初次参加演唱会，可以先看[应援教学](https://sekaicaller.ichika.cc/#guide)。页面提供《世界计划》应援入门讲座的 YouTube 官方原片和 B 站转载，提供五种基础动作的四拍循环示范，介绍 13 类动作与发声，并附 COLORFUL LIVE 历届观演须知。本站的练习拍型供演前参考，现场以当场公告和台上引导为准。

点击段落或歌词可跳转，点击标记可提前进入要练的动作。段落按主歌 A1、预副歌 B1、副歌 C1 等音乐结构编号。五种基础应援显示在左侧时间下方。同一乐段内只在起手时写一次名称，后续看小图标。换手后恢复或进入新段时再标名。

- **前挥、快挥、里打、上升气流**只提示起止和换势，跟着音乐挥棒，不显示逐拍点，也不播放提示音。前挥先试第 1、3 拍，快挥缩小幅度每拍一次，里打在第 2、4 拍向前击出，上升气流随整句缓抬再放下。
- **里跳**每次上击配一声 Hai，看节奏条上的菱形点。快而节奏感强的前奏、间奏和尾奏可以安排里跳，即使录音里没有喊声也可以作为本站练习建议。
- **拍手、PPPH** 等看右侧色块和竖线。拍手每个点拍一下，PPPH 每轮三个圆点拍手，菱形点上击喊 Hai。开启系统的「减少动态效果」后，落点照常移动和高亮，击拍时不放大。雨刷跟台上换向。跟唱只唱划线部分，回应按亮起的音节读。同一回应连续重复七次以上时合并显示次数。

点击 Call 本播放器的波形按钮，打开「应援设置」。13 类标记可分别显示或隐藏，有提示音的类型可单独开关和试听。隐藏后立即静音，再次显示沿用原音效选择。设置保存在当前浏览器，所有歌曲共用。里跳和 PPPH 使用较轻的提示人声。警报默认隐藏，打开后仅显示逐拍喊词。

练《アイドル新鋭隊》时，可以先从「过门 1」听六声「ハイ」，每声配一次里跳。再跳到「主歌 A1」或「预副歌 B1」练 PPPH。这首在第 1 拍、第 2 拍后半和第 3 拍各拍一下，第 4 拍上击喊 Hai。里跳和 PPPH 上击自带 Hai，不另标回应。成员介绍保持前挥，节奏条提示点名回应。

练《キラー》时，主歌开头第 2 拍连拍两下，第 4 拍再拍一下。第一轮拍 8 组，到「わかるでしょ」收手。第二轮拍 6 组，在「選択肢のスタンピード」前收手。两轮换好棒后都接前挥。前两轮副歌从头小幅快挥，末副歌先隔拍前挥，到「歩いてきた」再加快。[快挥和拍手的判断方法](docs/04-callbook.md#分辨快挥和拍手)

练《アイムマイン》时，前两次「Everything's gonna be alright」段落保持前挥。到尾声，接完「I」就拍第一掌，跟着每拍连拍 12 下。练《てらてら》时，序唱和弱副歌都拍七组「啪啪—啪」，末尾的鼓花留给换手。具体拍型是本站练习编排，详见[拍手复核](docs/04-callbook.md#拍手复核)。

练《キティ》时，过门和两次间奏分别跟 15、15、14 声 Hai。两轮副歌唱到「旋律」时继续快挥，尾奏上击 8 次后换快挥。练《ペンタトニック》时，听到英文数词再开始快挥，跟着回应点数到五。具体次数是本站练习编排。详见[制谱判断示例](docs/04-callbook.md#先听带喊再选动作)。

练《その音が鳴るなら》时，先试前奏的里跳，进主歌换前挥。两次短拍手都可以数成「啪啪—啪，啪啪—啪」。主歌 A2 连做七组「啪啪—啪」，共 21 掌。参见[全曲复核示例](docs/04-callbook.md#从一首歌复核全曲)。

练《FUN!!》时，先从「尾声合唱」听两次「うー」，每次拖声后跟三声「はい」，每声配一次前挥，连续三击要加快。第一轮接着数「1, 2, 3」，第二轮换词，省去数拍。练《Worlders》时，在「合唱间奏」跟八次「Oh yeah」，「尾声合唱」等长音结束再跟四次。

### COLORFUL LIVE 1st 至 4th

1st「Link」东京终场 24 首、2nd「Will」东京终场 23 首，3rd「Evolve」和 4th「Unison」东京昼夜场各 24 首，含安可均可练习。加上 5th，站内收录的 8 场共 107 首不同歌曲，跨场同曲共用[一份全曲谱](docs/03-assets.md#colorful-live-1st-至-4th)。

练《カトラリー》时，前奏拍七掌，第二段主歌先拍七掌，空过一次再接四掌。练《ノマド》时，第一轮和末轮副歌前各拍两掌，第二轮跟着贝斯前挥。《神っぽいな》的三轮「風」都先接三声 Fu，等「ぽいじゃん」唱完再接两声。

### COLORFUL LIVE 5th · Frontier 东京昼场与夜场

东京昼场和夜场各 24 首，含安可，均可练习。两场共用的《透明エレジー》《混沌ブギ》《オーバーライド》采用同阵容的 [5th 大阪夜场完整现场版](docs/03-assets.md#frontier-东京昼场与夜场)，台词和前奏时长以练习录音为准。

练《オーバーライド》时，前奏和第一次间奏各跟台上喊四声「ハイ」。第二次间奏先听「知らないね」的长音，等到 113.505 秒再上击四次。练《混沌ブギ》时，等「Get Down」唱完，从 136.131 秒起上击六次。后两处是本站的[器乐里跳编排](docs/04-callbook.md#先听带喊再选动作)。

练《Glory Steady Go!》时，第一轮答「歌いたい」，第二轮答「踊りたい」，末轮等主唱拖腔结束，听到「もっと？」再接。

练《JUMPIN’ OVER !》时，副歌三组双掌按「慢、快、慢」练，第二组间距只有前一组的一半。练《Be The MUSIC!》时，听「Brand new song!」下面的四声「ハイ」，每声上击一次，第二轮接「WAO!」。这些手势是本站练习编排。

### Sekai Symphony

Sekai Symphony 2021–2026 年的 20 场歌单中，131 首游戏歌曲均可练习。各场共用站内全曲，交响乐现场的编曲和长度可能不同。详见[练习版本说明](docs/03-assets.md#sekai-symphony)。

### 世界计划感谢祭 2nd 至 4th

2 至 6 周年共 14 场，去重后 154 首中有 146 首可练。2 周年的 3 场、3 周年的 4 场、4 周年的前夜祭及昼夜场均已配齐。跨场曲目共用同一份全曲 Call 本，现场换人、独唱或串烧时可按歌词找对应段落。

练《いーあるふぁんくらぶ》时，副歌先接两声「ハイ」，再跟唱歌名。《太陽系デスコ》第二轮主歌的「HA」每组四声。《Voices》首轮副歌接四句回声，末轮等乐队回来再接「涙」「痛みも」。

### 世界计划感谢祭 5th · Anniversary · DAY 1 / DAY 2

2025 年 10 月 18 日、19 日各 24 首，各有 23 首可练。每天的 4 首安可均已收录，串烧按单曲全长分别练习。DAY 1 第 3 首《失敗作少女》和 DAY 2 第 5 首《東京サマーセッション》待补，详见[练习版本与发行计划](docs/03-assets.md#世界计划感谢祭-5th)。

练《Journey》时，两轮预副歌都保持前挥，听到副歌的逐拍低鼓再换快挥。练《はしる! とおく! とどく!》时，前两轮各接三次「ワン・モア！」，末副歌先接一次，等下一段唱完再接三次。这些是按完整录音编排的练习建议。

### 世界计划感谢祭 6th · Anniversary · DAY 1 / DAY 2

DAY 1 共 32 首，29 首可练。第 1 首《ロストアンブレラ》、第 3 首《い〜やい〜やい〜や》和第 4 首《ヤンキーボーイ・ヤンキーガール》[待补同阵容全曲](docs/03-assets.md#世界计划感谢祭-6th-day-1)。

练《セカイはまだ始まってすらいない》时，序唱两轮各有三对「Hey」，第一对在 9.603 秒和 10.038 秒。副歌里听到「セカイはまだ」再接「まだ」。练《ドリーマーズビート》时，三轮副歌的「もう一回」都先起声，随后再跟强拍挥棒。

练《ぼくのかみさま》时，第二间奏跟着录音连拍八组「啪啪—啪」。练《星空オーケストラ》时，开头每隔 0.6 秒一掌，共 30 掌。末轮伴奏变轻时再拍 10 掌。

DAY 2 共 34 首，31 首可练。第 1 首《ルマ》、第 3 首《ロケットサイダー》和第 4 首《Surges》待补，详见[发行计划](docs/03-assets.md#世界计划感谢祭-6th-day-2)。

练《世界の歩き方》时，在两处过门和尾声听两声相隔 0.24 秒的拍手，先收棒再拍。练《ファイター》时，等「共に進め」唱完，听过吉他短句再接「Foo!」。这些是本站按录音整理的练习建议。

## 查找歌曲文件

在项目里按原曲名或 `pjsk-` 加游戏编号搜索即可。例如《アイムマイン》的[谱面目录](source/tracks/pjsk-368_アイムマイン/)、本机全曲 `assets/pjsk-368_アイムマイン.m4a` 和[封面](assets/covers/pjsk-368_アイムマイン.webp)共用 `pjsk-368_アイムマイン`。站内链接只用编号，旧的 `#song` 仍能进入默认曲目。

## 手工调谱

运行 `npm run editor`，打开本机的 [Call 调谱台](http://127.0.0.1:4175/)。选曲后，点击波形或歌词定位；点中一个 Call 可循环试听。拖色块平移整段，拖边缘调起止，前挥、快挥、里打和上升气流在「动作区间」调起止，里跳、拍手等可拖圆点调单个落点。也可用方向键按选定的毫秒步长微调。调谱台会检查同句手势冲突，警报同时占用手部和声部。

制谱时默认不添加「特别说明」。只有项目负责人明确要求时才填写。调谱台保留 Markdown 编辑和预览，留空时练习页不显示说明栏。

点「保存修订」写入该曲的 `review.json`，保留冻结初稿和来源。调谱台下方可展开「参考来源」和「已保存的修订」对照查看，制作依据只在本机调谱台显示。操作与保存规则见[手工调谱说明](docs/07-maintenance.md#手工调谱)。

## 制谱与发布

项目负责人已确认所有歌曲资源获准用于本站的非商用用途。制谱时自行在线获取缺少的素材并核对版本，每首完成时只留一份简短的[来源记录](docs/templates/references.json)。新谱抽查首个动作、复杂段和结尾，局部修订只查改动处。每批统一运行一次 `npm test`。要求提交改动时，默认推送到 `main` 触发 Cloudflare Pages 发布，无需等待或检查部署状态。详见[维护说明](docs/07-maintenance.md)。
