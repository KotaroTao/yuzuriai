// ============================================================
// ゆずりあいEX キャラ・ステージデータ
// ------------------------------------------------------------
// ai（動き方）の種類
//   yield     … こちらと反対側へ素直に避ける（delay: 反応の遅さ, lock: 直前は動かない）
//   straight  … 一切避けない
//   sway      … ふらふら左右に揺れる（freq, amp）
//   late      … こちらが動いた delay 秒後に、こちらの側へ寄ってくる
//   charge    … すれ違う直前（at 秒前）にこちらの側へ寄ってくる
//   wide      … 2人で道をふさぐ。こちらが立ち止まると一列になる
//   wideSelf  … 2人で道をふさぐが、直前（at 秒前）に自分から片側へ寄る
//   mirror    … こちらの真似をしてしまう。立ち止まると譲ってくれる
//   hop       … 一定の間隔（period 秒）で左右に跳ねる。直前は止まる
//   random    … 気まぐれに左右へ動く（動く前に「！」が出る）。直前は止まる
//   feint     … 直前にこちらへ寄るが、すぐ元の側へ戻る
//   behind    … 後ろから追い抜いてくる（自転車・ランナーなど）
// p.count を付けると、その人数が一列（行列）でやってくる
// hit … 当たり判定の幅（標準 0.62。大きいほどよけにくい、0.45 は小さい）
// look … 見た目。emoji を指定すると絵文字そのものが歩いてくる
// ============================================================
(function () {
'use strict';

const REGIONS = ['北海道・東北', '関東', '中部', '近畿', '中国・四国', '九州・沖縄'];

// 見た目の短縮記法
const P = (body, hair, extra = {}) => Object.assign({ body, hair }, extra);
const E = (emoji, size = 34) => ({ emoji, size });

// ---------------- 全国共通キャラ（ステージが進むと順に登場） ----------------
// stage: 全国行脚モードで初登場するステージ番号（0 = 北海道）
const COMMON = [
  { id: 'normal', name: '一般人', icon: '🙂', ai: 'yield', speed: 1.6, stage: 0,
    look: P('#5f86b0', '#3a2a1a'), desc: 'どこにでもいる普通の人。素直に道を譲ってくれる。' },
  { id: 'phone', name: '歩きスマホ', icon: '📱', ai: 'straight', speed: 1.5, stage: 0,
    look: P('#8a6fb0', '#222', { lookDown: true, hold: '📱' }), desc: '画面しか見ていない。こちらの存在に気づいていない。' },
  { id: 'elder', name: 'お年寄り', icon: '👴', ai: 'straight', speed: 0.8, stage: 1, p: { manner: true },
    look: P('#9a8a70', '#e8e8e8', { cane: true }), desc: 'ゆっくり歩く。早めに道を空けるとマナーボーナス。' },
  { id: 'drunk', name: '酔っ払いサラリーマン', icon: '🍺', ai: 'sway', speed: 1.4, stage: 2,
    look: P('#3d4a5c', '#222', { skin: '#f3a58e', tie: '#c0392b', hold: '🍺' }), desc: '二次会帰り。千鳥足で左右に揺れている。' },
  { id: 'shufu', name: 'タイミングの悪い主婦', icon: '🛍️', ai: 'late', speed: 1.7, stage: 3,
    look: P('#c07a8a', '#4a2a1a', { hold: '🛍️' }), desc: '避けようとしてくれるが、いつもワンテンポ遅い。' },
  { id: 'ojisan', name: 'ぶつかりおじさん', icon: '💢', ai: 'charge', speed: 1.9, stage: 4,
    look: P('#4a4a4a', '#777', { bald: true, tie: '#1d3b6b', w: 30 }), desc: 'わざと肩をぶつけにくる迷惑な人。💢が出たら要注意。' },
  { id: 'bike', name: '自転車', icon: '🚲', ai: 'straight', speed: 5.0, stage: 5, p: { bell: true },
    look: { bike: true, body: '#d08a30', helmet: '#e04040' }, desc: '歩道を猛スピードで走ってくる。ベルが鳴ったら注意。' },
  { id: 'pair', name: '横並び女子高生', icon: '💬', ai: 'wide', speed: 1.5, stage: 6,
    look: P('#2f4f8f', '#2a1a10', { ribbon: '#d23c4a', legs: '#3a3a4a' }), desc: 'おしゃべりに夢中で、2人で道をふさいでいる。' },
  { id: 'polite', name: '譲り合いすぎる人', icon: '😅', ai: 'mirror', speed: 1.7, stage: 7,
    look: P('#5aa070', '#333'), desc: '気をつかいすぎて、こちらと同じ方へ避けてしまう。' },
  { id: 'kid', name: '走り回る子ども', icon: '🧒', ai: 'hop', speed: 2.2, stage: 8, hit: 0.45, p: { period: 1.1 },
    look: P('#f0a030', '#3a2a1a', { w: 20, hat: 'cap', hatColor: '#2a7ad0' }), desc: 'じっとしていられない。左右に跳ねるように走る。' },
  { id: 'jogger', name: 'ジョギングする人', icon: '🏃', ai: 'behind', speed: 5.6, stage: 9,
    look: P('#30a0e0', '#222', { hat: 'cap', hatColor: '#fff' }), desc: '後ろから軽快に追い抜いていく。' },
  { id: 'tourist', name: '地図を見る観光客', icon: '🗺️', ai: 'random', speed: 1.3, stage: 10,
    look: P('#e0c060', '#6a4a2a', { hold: '🗺️', hat: 'cap', hatColor: '#d06030' }), desc: '道に迷って、ふいに左右へ向きを変える。' },
  { id: 'dogwalk', name: '犬の散歩', icon: '🐩', ai: 'wideSelf', speed: 1.5, stage: 11,
    look: P('#7a9ac0', '#5a3a2a'), look2: E('🐩', 26), desc: '犬が反対側を歩いていて、リードで道がふさがる。' },
  { id: 'stroller', name: 'ベビーカー', icon: '👶', ai: 'straight', speed: 1.2, stage: 12, hit: 0.76, p: { manner: true },
    look: P('#e8a0b0', '#4a2a1a', { hold: '👶' }), desc: '横幅が広い。早めに道を空けるとマナーボーナス。' },
  { id: 'delivery', name: '大荷物の配達員', icon: '📦', ai: 'yield', speed: 2.0, stage: 13, hit: 0.74, p: { delay: 0.5 },
    look: P('#7a5a3a', '#222', { hold: '📦', hat: 'cap', hatColor: '#7a5a3a' }), desc: '荷物で前が見えにくく、避けるのが少し遅い。' },
  { id: 'feint', name: 'フェイントおじさん', icon: '🙃', ai: 'feint', speed: 1.8, stage: 14,
    look: P('#6a5a8a', '#555', { bald: true }), desc: '寄ってくると見せかけて、すぐ戻る。慌てると逆にぶつかる。' },
  { id: 'school', name: '遠足の小学生', icon: '🚸', ai: 'yield', speed: 1.6, stage: 16, hit: 0.5, p: { count: 4 },
    look: P('#f0d040', '#222', { w: 20, hat: 'cap', hatColor: '#f0d040' }), desc: '黄色い帽子で一列になって歩いてくる。' },
  { id: 'bikeback', name: '後ろから来る自転車', icon: '🔔', ai: 'behind', speed: 6.5, stage: 18, p: { bell: true },
    look: { bike: true, body: '#3a8a5a', helmet: '#f0c020' }, desc: 'ベルを鳴らしながら後ろから追い抜いていく。' },
  { id: 'foodbike', name: 'フードデリバリー', icon: '🍔', ai: 'straight', speed: 5.5, stage: 20, p: { bell: true },
    look: { bike: true, body: '#2a2a2a', helmet: '#40c060' }, desc: '料理を冷まさないよう、全速力で向かってくる。' },
  { id: 'rush', name: '急ぎ足のビジネスマン', icon: '💼', ai: 'yield', speed: 2.6, stage: 22, p: { delay: 0.4 },
    look: P('#2a3a5a', '#222', { tie: '#a02a2a', hold: '💼' }), desc: '歩くのが速い。ギリギリまで避けてくれない。' },
];

// ---------------- 47都道府県（北から順にステージになる） ----------------
// theme: 背景の雰囲気 / cap: ゴールの駅
const PREFS = [
  { name: '北海道', cap: '札幌', region: 0, theme: 'hokkaido', chars: [
    { id: 'hk_snow', name: '雪かき中のおじさん', icon: '❄️', ai: 'straight', speed: 1.0, hit: 0.78,
      look: P('#3b5b8a', '#333', { hat: 'beanie', hatColor: '#d03030', w: 30 }), desc: 'スコップで雪をかきながら進んでくる。横幅に注意。' },
    { id: 'hk_fox', name: 'キタキツネ', icon: '🦊', ai: 'hop', speed: 2.0, hit: 0.45, p: { period: 1.2 },
      look: E('🦊', 28), desc: 'ぴょんぴょん跳ねて道を横切る。かわいいけど触っちゃダメ。' },
  ] },
  { name: '青森県', cap: '青森', region: 0, theme: 'snow', chars: [
    { id: 'ao_apple', name: 'りんご箱を運ぶ農家さん', icon: '🍎', ai: 'straight', speed: 1.1, hit: 0.76,
      look: P('#7a5a3a', '#333', { hat: 'tenugui', hold: '🍎' }), desc: 'りんごがぎっしりの木箱を抱えて、前がよく見えていない。' },
    { id: 'ao_haneto', name: 'ねぶた祭りのハネト', icon: '🏮', ai: 'hop', speed: 2.0, p: { period: 1.0 },
      look: P('#f4f4f4', '#222', { hat: 'hachimaki', hatColor: '#d03030', hold: '🏮' }), desc: '「ラッセラー！」の掛け声で跳ねながら近づいてくる。' },
  ] },
  { name: '岩手県', cap: '盛岡', region: 0, theme: 'snow', chars: [
    { id: 'iw_wanko', name: 'わんこそばで満腹の人', icon: '🥣', ai: 'sway', speed: 1.0, p: { amp: 1.4, freq: 1.6 },
      look: P('#c9a26b', '#333', { w: 32 }), desc: '100杯食べた直後。おなかが重くてふらふら。' },
    { id: 'iw_zashiki', name: '座敷わらし', icon: '🎎', ai: 'random', speed: 1.4, hit: 0.45,
      look: P('#c0392b', '#111', { w: 20 }), desc: '見かけると幸運が訪れるという。気まぐれに左右へ動く。' },
  ] },
  { name: '宮城県', cap: '仙台', region: 0, theme: 'town', chars: [
    { id: 'mi_gyutan', name: '牛タン屋の行列', icon: '🐮', ai: 'straight', speed: 1.3, p: { count: 4 },
      look: P('#556070', '#333'), desc: '人気店の行列がそのまま歩いてきた。最後尾まで気を抜くな。' },
    { id: 'mi_tanabata', name: '七夕飾りを運ぶ2人', icon: '🎋', ai: 'wideSelf', speed: 1.3,
      look: P('#2f7d6d', '#222', { hold: '🎋' }), desc: '長い吹き流しを2人で運ぶ。直前で片側に寄せてくれる。' },
  ] },
  { name: '秋田県', cap: '秋田', region: 0, theme: 'snow', chars: [
    { id: 'ak_namahage', name: 'なまはげ', icon: '👹', ai: 'charge', speed: 2.0, p: { at: 0.6, warn: 1.4 },
      look: E('👹', 36), desc: '「悪い子はいねがー！」直前でこちらに迫ってくる。' },
    { id: 'ak_dog', name: '秋田犬の散歩', icon: '🐕', ai: 'wideSelf', speed: 1.4,
      look: P('#8a6a4a', '#333', { hat: 'beanie', hatColor: '#3a6ab0' }), look2: E('🐕', 30), desc: 'もふもふの大型犬。直前で飼い主のほうへ寄せてくれる。' },
  ] },
  { name: '山形県', cap: '山形', region: 0, theme: 'snow', chars: [
    { id: 'ya_cherry', name: 'さくらんぼ狩り帰りの人', icon: '🍒', ai: 'yield', speed: 1.6, p: { delay: 0.45 },
      look: P('#e86a8a', '#3a2a1a', { hold: '🍒' }), desc: 'さくらんぼに夢中で、避けるのが少し遅い。' },
    { id: 'ya_hanagasa', name: '花笠踊りの踊り手', icon: '🌸', ai: 'sway', speed: 1.4, p: { amp: 1.5, freq: 2.8 },
      look: P('#e05080', '#222', { hat: 'kasa', hatColor: '#f080a0' }), desc: '花笠をくるくる回しながら左右に揺れる。' },
  ] },
  { name: '福島県', cap: '福島', region: 0, theme: 'town', chars: [
    { id: 'fu_akabeko', name: '赤べこの着ぐるみ', icon: '🐂', ai: 'mirror', speed: 1.5,
      look: E('🐂', 34), desc: '首をゆらゆら振っていたら、つられてこちらと同じ方へ。' },
    { id: 'fu_peach', name: '桃をかかえた人', icon: '🍑', ai: 'late', speed: 1.6, p: { delay: 0.5 },
      look: P('#f09ab0', '#3a2a1a', { hold: '🍑' }), desc: '桃を落とさないよう慎重。だから反応が遅い。' },
  ] },
  { name: '茨城県', cap: '水戸', region: 1, theme: 'town', chars: [
    { id: 'ib_natto', name: '納豆を混ぜながら歩く人', icon: '🥢', ai: 'late', speed: 1.5, p: { delay: 0.6 },
      look: P('#a08050', '#333', { hold: '🥢' }), desc: '粘りが出るまで混ぜるのに集中。動きがワンテンポ遅れる。' },
    { id: 'ib_ume', name: '梅見の団体', icon: '🌼', ai: 'yield', speed: 1.4, p: { count: 3 },
      look: P('#8a5aa0', '#ccc', { hat: 'cap', hatColor: '#f4f4f4' }), desc: '偕楽園帰りの団体さん。列のまま素直に避けてくれる。' },
  ] },
  { name: '栃木県', cap: '宇都宮', region: 1, theme: 'town', chars: [
    { id: 'to_gyoza', name: '餃子を食べ歩く人', icon: '🥟', ai: 'yield', speed: 1.7, p: { delay: 0.55 },
      look: P('#d9a050', '#222', { hold: '🥟' }), desc: '焼きたて餃子に夢中で、反応が少し遅い。' },
    { id: 'to_monkey', name: '日光のおさる', icon: '🐒', ai: 'random', speed: 2.0, hit: 0.45,
      look: E('🐒', 28), desc: '観光客の荷物を狙っている。動きが読めない。' },
  ] },
  { name: '群馬県', cap: '前橋', region: 1, theme: 'town', chars: [
    { id: 'gu_wind', name: 'からっ風に吹かれる人', icon: '🌬️', ai: 'sway', speed: 1.5, p: { amp: 1.8, freq: 1.8 },
      look: P('#6a7a8a', '#333', { hat: 'beanie', hatColor: '#555' }), desc: '冬の強い北風「からっ風」で左右に流される。' },
    { id: 'gu_onsen', name: '湯上がりの温泉客', icon: '🛁', ai: 'straight', speed: 1.0, p: { manner: true },
      look: P('#4a6aa0', '#222', { hat: 'tenugui' }), desc: '草津の湯でぽかぽか。のんびりまっすぐ歩いてくる。' },
  ] },
  { name: '埼玉県', cap: 'さいたま', region: 1, theme: 'city', chars: [
    { id: 'sa_train', name: '鉄道写真を撮る人', icon: '📷', ai: 'straight', speed: 1.3, hit: 0.72,
      look: P('#4a5a3a', '#222', { hold: '📷', hat: 'cap', hatColor: '#333' }), desc: '大きなカメラとリュック。電車しか見ていない。' },
    { id: 'sa_senbei', name: 'せんべいをかじる人', icon: '🍘', ai: 'mirror', speed: 1.7, p: { delay: 0.2 },
      look: P('#b07a40', '#333', { hold: '🍘' }), desc: 'パリッという音に気を取られ、こちらと同じ方へ動いてしまう。' },
  ] },
  { name: '千葉県', cap: '千葉', region: 1, theme: 'town', chars: [
    { id: 'ch_surf', name: 'サーフボードを抱えた人', icon: '🏄', ai: 'straight', speed: 1.6, hit: 0.8,
      look: P('#2aa0c0', '#c08a40', { skin: '#d8a070' }), desc: '九十九里浜帰り。ボードが長いので大きめに避けよう。' },
    { id: 'ch_peanut', name: '落花生農家さん', icon: '🥜', ai: 'yield', speed: 1.6,
      look: P('#9a7a4a', '#333', { hat: 'kasa', hatColor: '#d8c080', skin: '#d8a070' }), desc: '日焼けした笑顔で、素直に道を譲ってくれる。' },
  ] },
  { name: '東京都', cap: '東京', region: 1, theme: 'city', chars: [
    { id: 'tk_rush', name: '満員電車帰りの会社員たち', icon: '🚃', ai: 'straight', speed: 2.0, p: { count: 5 },
      look: P('#333', '#222', { tie: '#3a5a8a' }), desc: '改札から一斉に流れ出てきた。誰も止まらない。' },
    { id: 'tk_selfie', name: '自撮りに夢中な人', icon: '🤳', ai: 'random', speed: 1.4,
      look: P('#e0a0c0', '#c08a40', { hold: '🤳' }), desc: 'いい角度を探して、ふいに左右へ動く。' },
    { id: 'tk_runner', name: '皇居ランナー', icon: '👟', ai: 'behind', speed: 6.0,
      look: P('#ff7a30', '#222', { hat: 'cap', hatColor: '#222' }), desc: '皇居一周の途中。後ろから颯爽と追い抜いていく。' },
  ] },
  { name: '神奈川県', cap: '横浜', region: 1, theme: 'city', chars: [
    { id: 'ka_nikuman', name: '中華街の食べ歩き客', icon: '🧧', ai: 'late', speed: 1.6, p: { delay: 0.5 },
      look: P('#c03030', '#222', { hold: '🥟' }), desc: '肉まんを頬張りながら歩く。反応がワンテンポ遅い。' },
    { id: 'ka_enoden', name: '江ノ電を撮る観光客', icon: '📸', ai: 'random', speed: 1.3,
      look: P('#60a0a0', '#3a2a1a', { hold: '📸' }), desc: '踏切の向こうの電車を狙って、右へ左へ。' },
  ] },
  { name: '新潟県', cap: '新潟', region: 2, theme: 'snow', chars: [
    { id: 'ni_rice', name: '米俵を担ぐ人', icon: '🌾', ai: 'straight', speed: 1.0, hit: 0.8,
      look: P('#8a7a5a', '#222', { hat: 'hachimaki', hatColor: '#f4f4f4', w: 32 }), desc: '新米の米俵をかついでいる。大きいので早めに避けて。' },
    { id: 'ni_ski', name: 'スキー板をかついだ人', icon: '🎿', ai: 'straight', speed: 1.8, hit: 0.76,
      look: P('#d04040', '#222', { hat: 'beanie', hatColor: '#3050c0' }), desc: 'これから雪山へ。板の先っぽに注意。' },
  ] },
  { name: '富山県', cap: '富山', region: 2, theme: 'snow', chars: [
    { id: 'tm_medicine', name: '置き薬の配達人', icon: '💊', ai: 'yield', speed: 1.8, hit: 0.72,
      look: P('#3a4a7a', '#222', { hat: 'cap', hatColor: '#3a4a7a' }), desc: '大きな薬箱を背負っている。礼儀正しく避けてくれる。' },
    { id: 'tm_squid', name: 'ホタルイカ漁帰りの漁師', icon: '🦑', ai: 'sway', speed: 1.3, p: { amp: 1.3, freq: 2.0 },
      look: P('#2a5a8a', '#333', { hat: 'tenugui' }), desc: '夜通しの漁で眠そう。ふらりと揺れる。' },
  ] },
  { name: '石川県', cap: '金沢', region: 2, theme: 'kyoto', chars: [
    { id: 'is_gold', name: '金箔ソフトを食べる観光客', icon: '🍦', ai: 'random', speed: 1.3,
      look: P('#f0d060', '#3a2a1a', { hold: '🍦' }), desc: '金箔が飛ばないよう気を取られ、ふいに動く。' },
    { id: 'is_kimono', name: '着物の人', icon: '👘', ai: 'straight', speed: 0.9, p: { manner: true },
      look: P('#b04070', '#222', { w: 24 }), desc: '加賀友禅の着物姿でしずしずと歩く。早めに道を空けよう。' },
  ] },
  { name: '福井県', cap: '福井', region: 2, theme: 'town', chars: [
    { id: 'fk_dino', name: '恐竜の着ぐるみ', icon: '🦖', ai: 'charge', speed: 1.8, hit: 0.7, p: { at: 0.6 },
      look: E('🦖', 38), desc: '中の人がノリノリ。直前でこちらに迫ってくる。' },
    { id: 'fk_glasses', name: 'メガネが曇った人', icon: '👓', ai: 'mirror', speed: 1.6,
      look: P('#5a6a7a', '#333'), desc: 'メガネが曇って前が見えず、なぜかこちらと同じ方へ。' },
  ] },
  { name: '山梨県', cap: '甲府', region: 2, theme: 'town', chars: [
    { id: 'yn_houtou', name: 'ほうとうで満腹の人', icon: '🍲', ai: 'sway', speed: 1.0, p: { amp: 1.3, freq: 1.5 },
      look: P('#b08040', '#333', { w: 32 }), desc: '具だくさんのほうとうを完食。ゆっくりふらふら。' },
    { id: 'yn_fuji', name: '富士登山帰りの人', icon: '🏔️', ai: 'straight', speed: 1.2, hit: 0.76,
      look: P('#c05030', '#222', { hat: 'cap', hatColor: '#3a6a3a' }), desc: '大きなザックを背負い、避ける気力が残っていない。' },
  ] },
  { name: '長野県', cap: '長野', region: 2, theme: 'snow', chars: [
    { id: 'ng_soba', name: 'そば出前の自転車', icon: '🥡', ai: 'behind', speed: 6.0, p: { bell: true },
      look: { bike: true, body: '#f4f4f4', helmet: '#222' }, desc: 'そばがのびないよう、後ろから全速力で追い抜く。' },
    { id: 'ng_temple', name: '善光寺参りの団体', icon: '🙏', ai: 'yield', speed: 1.3, p: { count: 4 },
      look: P('#6a5a8a', '#ddd', { hat: 'cap', hatColor: '#e0e0e0' }), desc: '「一生に一度は善光寺」。列のまま素直に避けてくれる。' },
  ] },
  { name: '岐阜県', cap: '岐阜', region: 2, theme: 'kyoto', chars: [
    { id: 'gi_ukai', name: '鵜飼の鵜', icon: '🐦', ai: 'hop', speed: 2.0, hit: 0.45, p: { period: 1.0 },
      look: E('🐦', 28), desc: '鵜匠のもとから逃げ出した？ 規則正しく跳ねる。' },
    { id: 'gi_shirakawa', name: '雪下ろし帰りの人', icon: '🏠', ai: 'straight', speed: 1.1, hit: 0.74,
      look: P('#5a4a3a', '#222', { hat: 'beanie', hatColor: '#a03030' }), desc: '合掌造りの屋根の雪下ろしを終えてへとへと。' },
  ] },
  { name: '静岡県', cap: '静岡', region: 2, theme: 'town', chars: [
    { id: 'sz_tea', name: '茶摘みさん', icon: '🍵', ai: 'yield', speed: 1.6,
      look: P('#2a6a3a', '#222', { hat: 'tenugui', ribbon: '#d03030' }), desc: 'かすりの着物に赤いたすき。笑顔で道を譲ってくれる。' },
    { id: 'sz_lookup', name: '富士山を見上げて歩く人', icon: '🗻', ai: 'straight', speed: 1.5,
      look: P('#7090c0', '#333'), desc: '富士山に見とれて、前をまったく見ていない。' },
  ] },
  { name: '愛知県', cap: '名古屋', region: 2, theme: 'city', chars: [
    { id: 'ai_ebi', name: 'えびフライを持つ人', icon: '🍤', ai: 'late', speed: 1.7, p: { delay: 0.5 },
      look: P('#e0a040', '#3a2a1a', { hold: '🍤' }), desc: 'しっぽまでサクサク。食べるのに夢中で反応が遅れる。' },
    { id: 'ai_factory', name: '工場の交代勤務の列', icon: '🚗', ai: 'straight', speed: 2.0, p: { count: 4 },
      look: P('#4a6a9a', '#222', { hat: 'cap', hatColor: '#4a6a9a' }), desc: '作業着の一団が足早にやってくる。' },
  ] },
  { name: '三重県', cap: '津', region: 3, theme: 'kyoto', chars: [
    { id: 'me_ninja', name: '忍者', icon: '🥷', ai: 'feint', speed: 2.2, p: { at: 1.0, back: 0.65 },
      look: E('🥷', 32), desc: '伊賀の里から来た。直前でこちらへ寄るのは分身の術…すぐ戻る！' },
    { id: 'me_ama', name: '伊勢えびを抱えた海女さん', icon: '🦞', ai: 'straight', speed: 1.4, hit: 0.72,
      look: P('#f4f4f4', '#222', { hat: 'tenugui', hold: '🦞' }), desc: '獲れたての伊勢えびを大事に抱えている。' },
  ] },
  { name: '滋賀県', cap: '大津', region: 3, theme: 'town', chars: [
    { id: 'sg_cycle', name: 'びわ湖一周のサイクリスト', icon: '🚴', ai: 'behind', speed: 7.0, p: { bell: true },
      look: { bike: true, body: '#20a0e0', helmet: '#f4f4f4' }, desc: '琵琶湖一周の途中。後ろから一気に抜いていく。' },
    { id: 'sg_tanuki', name: 'たぬきの置物を運ぶ人', icon: '🦝', ai: 'straight', speed: 1.0, hit: 0.8,
      look: P('#8a6a4a', '#333', { w: 32 }), desc: '信楽焼のたぬきが大きすぎて、前が見えていない。' },
  ] },
  { name: '京都府', cap: '京都', region: 3, theme: 'kyoto', chars: [
    { id: 'ky_maiko', name: '舞妓さん', icon: '💮', ai: 'straight', speed: 0.9, p: { manner: true },
      look: P('#d04070', '#111', { skin: '#fdf3ee', w: 24 }), desc: 'おこぼ（下駄）でしずしずと。早めに道を空けると喜ばれる。' },
    { id: 'ky_school', name: '修学旅行生の列', icon: '🏯', ai: 'yield', speed: 1.6, p: { count: 5 },
      look: P('#22305a', '#222'), desc: '班行動のはずが、一列になって押し寄せてくる。' },
  ] },
  { name: '大阪府', cap: '大阪', region: 3, theme: 'city', chars: [
    { id: 'os_obachan', name: '飴ちゃんをくれるおばちゃん', icon: '🍬', ai: 'charge', speed: 1.9, p: { at: 0.6, warn: 1.4 },
      look: P('#c040a0', '#6a3a8a', { w: 30 }), desc: '「飴ちゃんあげよか？」と直前でこちらに寄ってくる。' },
    { id: 'os_takoyaki', name: 'たこ焼きを食べ歩く人', icon: '🐙', ai: 'late', speed: 1.7, p: { delay: 0.5 },
      look: P('#e08040', '#222', { hold: '🐙' }), desc: '熱々のたこ焼きでハフハフ。動きがワンテンポ遅い。' },
    { id: 'os_tsukkomi', name: 'ツッコミ芸人の卵', icon: '🎤', ai: 'mirror', speed: 1.8, p: { delay: 0.12 },
      look: P('#f0c020', '#222', { tie: '#222' }), desc: '「なんでやねん！」とこちらの動きにノッてくる。' },
  ] },
  { name: '兵庫県', cap: '神戸', region: 3, theme: 'city', chars: [
    { id: 'hy_madam', name: 'おしゃれマダム', icon: '👒', ai: 'straight', speed: 1.1, p: { manner: true },
      look: P('#f4e0c0', '#6a3a2a', { hat: 'kasa', hatColor: '#f4f4f4' }), desc: '大きな帽子で優雅にまっすぐ歩いてくる。' },
    { id: 'hy_ouen', name: '高校野球の応援団', icon: '📣', ai: 'wide', speed: 1.5,
      look: P('#f4f4f4', '#222', { hat: 'hachimaki', hatColor: '#d03030' }), desc: '肩を組んで歩いてくる。立ち止まれば一列になってくれる。' },
  ] },
  { name: '奈良県', cap: '奈良', region: 3, theme: 'kyoto', chars: [
    { id: 'nr_deer', name: 'せんべいを狙う鹿', icon: '🦌', ai: 'charge', speed: 2.2, p: { at: 0.6 },
      look: E('🦌', 34), desc: '鹿せんべいの匂いを嗅ぎつけて、直前でこちらへ突進！' },
    { id: 'nr_tourist', name: '鹿に追われる観光客', icon: '😱', ai: 'random', speed: 2.0,
      look: P('#60a060', '#3a2a1a', { hat: 'cap', hatColor: '#d0a030' }), desc: '鹿から逃げ回っていて、どこへ動くか分からない。' },
  ] },
  { name: '和歌山県', cap: '和歌山', region: 3, theme: 'town', chars: [
    { id: 'wk_ume', name: '梅干しですっぱい顔の人', icon: '😖', ai: 'sway', speed: 1.4, p: { amp: 1.4, freq: 2.6 },
      look: P('#c04050', '#333'), desc: '梅干しのあまりのすっぱさに身をよじる。' },
    { id: 'wk_panda', name: 'パンダの着ぐるみ', icon: '🐼', ai: 'straight', speed: 1.0, hit: 0.8,
      look: E('🐼', 38), desc: 'ずんぐりして横幅が広い。早めによけよう。' },
  ] },
  { name: '鳥取県', cap: '鳥取', region: 4, theme: 'town', chars: [
    { id: 'tt_camel', name: '砂丘のラクダ', icon: '🐫', ai: 'straight', speed: 0.9, hit: 0.8,
      look: E('🐫', 40), desc: '鳥取砂丘から散歩に来た。マイペースで大きい。' },
    { id: 'tt_pear', name: '梨農家さん', icon: '🍐', ai: 'yield', speed: 1.6,
      look: P('#7a9a3a', '#333', { hat: 'kasa', hatColor: '#d8c080' }), desc: 'みずみずしい二十世紀梨のように、さわやかに避けてくれる。' },
  ] },
  { name: '島根県', cap: '松江', region: 4, theme: 'kyoto', chars: [
    { id: 'sm_enmusubi', name: '縁結び祈願の人', icon: '💞', ai: 'mirror', speed: 1.6, p: { delay: 0.15 },
      look: P('#e080a0', '#3a2a1a'), desc: '出雲で良縁祈願。つい誰とでも同じ方向へ動いてしまう。' },
    { id: 'sm_shijimi', name: 'しじみ漁の漁師', icon: '🐚', ai: 'straight', speed: 1.2, hit: 0.72,
      look: P('#3a5a7a', '#333', { hat: 'tenugui' }), desc: '宍道湖のしじみがたっぷり入ったかごを抱えている。' },
  ] },
  { name: '岡山県', cap: '岡山', region: 4, theme: 'town', chars: [
    { id: 'ok_momotaro', name: '桃太郎ご一行', icon: '🍡', ai: 'straight', speed: 1.7, p: { count: 4 },
      look: P('#f080a0', '#222', { hat: 'hachimaki', hatColor: '#f4f4f4' }),
      looks: [null, E('🐕', 26), E('🐒', 26), E('🐦', 26)], desc: 'きびだんごで仲間になった一行。鬼ヶ島へ一直線。' },
    { id: 'ok_denim', name: 'ジーンズ職人', icon: '👖', ai: 'yield', speed: 1.7,
      look: P('#2a4a8a', '#222', { legs: '#2a4a8a' }), desc: '児島デニムの職人。きっちり避けてくれる。' },
  ] },
  { name: '広島県', cap: '広島', region: 4, theme: 'city', chars: [
    { id: 'hi_momiji', name: 'もみじ饅頭の売り子', icon: '🍁', ai: 'yield', speed: 1.7, p: { delay: 0.4 },
      look: P('#d06030', '#222', { hold: '🍁' }), desc: '「焼きたてですよ〜」と声をかけつつ避けてくれる。' },
    { id: 'hi_fans', name: '野球観戦帰りのファン', icon: '🧢', ai: 'wide', speed: 1.6,
      look: P('#d02020', '#222', { hat: 'cap', hatColor: '#d02020' }), desc: '勝利に大喜びで肩を組んでいる。立ち止まれば一列に。' },
  ] },
  { name: '山口県', cap: '山口', region: 4, theme: 'town', chars: [
    { id: 'yg_fugu', name: 'ふぐ提灯を持つ人', icon: '🐡', ai: 'straight', speed: 1.4, hit: 0.74,
      look: P('#5a7aa0', '#222', { hold: '🐡' }), desc: 'ふくらんだふぐ提灯がとにかく大きい。' },
    { id: 'yg_cave', name: '鍾乳洞帰りの探検家', icon: '🔦', ai: 'random', speed: 1.5,
      look: P('#8a7a4a', '#333', { hat: 'helmet', hatColor: '#f0c020' }), desc: '秋芳洞の暗さに目が慣れず、ふらっと動く。' },
  ] },
  { name: '徳島県', cap: '徳島', region: 4, theme: 'town', chars: [
    { id: 'tk2_awa', name: '阿波踊りの踊り手', icon: '💃', ai: 'sway', speed: 1.6, p: { amp: 1.7, freq: 3.0 },
      look: P('#3a5aa0', '#222', { hat: 'kasa', hatColor: '#c8a060' }), desc: '「踊る阿呆に見る阿呆」。リズムよく左右に揺れる。' },
    { id: 'tk2_sudachi', name: 'すだちを配る人', icon: '🍋', ai: 'charge', speed: 1.8, p: { at: 0.6 },
      look: P('#60a040', '#333', { hold: '🍋' }), desc: '「これ、かけて食べて！」と直前で寄ってくる。' },
  ] },
  { name: '香川県', cap: '高松', region: 4, theme: 'town', chars: [
    { id: 'kg_udon', name: 'うどん屋をハシゴする人', icon: '🍜', ai: 'behind', speed: 5.8,
      look: P('#f0f0e0', '#222'), desc: '次のうどん屋へ急いでいる。後ろから走って追い抜く。' },
    { id: 'kg_konpira', name: 'こんぴら参り帰りの人', icon: '⛩️', ai: 'straight', speed: 0.9, p: { manner: true },
      look: P('#7a6a5a', '#ccc', { cane: true }), desc: '785段の石段を往復して、ひざが笑っている。' },
  ] },
  { name: '愛媛県', cap: '松山', region: 4, theme: 'town', chars: [
    { id: 'eh_mikan', name: 'みかん箱を運ぶ人', icon: '🍊', ai: 'straight', speed: 1.1, hit: 0.76,
      look: P('#f08a20', '#333', { hold: '🍊' }), desc: 'みかんがぎっしり。重くて避ける余裕がない。' },
    { id: 'eh_henro', name: 'お遍路さん', icon: '📿', ai: 'straight', speed: 1.3, p: { manner: true },
      look: P('#f4f4f4', '#333', { hat: 'kasa', hatColor: '#d8c080' }), desc: '白装束に菅笠。八十八か所を巡る途中。道を譲ると気持ちがいい。' },
  ] },
  { name: '高知県', cap: '高知', region: 4, theme: 'south', chars: [
    { id: 'kc_yosakoi', name: 'よさこいの踊り子', icon: '🎶', ai: 'hop', speed: 2.0, p: { period: 0.9 },
      look: P('#e04060', '#222', { hat: 'hachimaki', hatColor: '#f0c020' }), desc: '鳴子を鳴らしてリズミカルに左右へ跳ねる。' },
    { id: 'kc_katsuo', name: 'カツオの一本釣り漁師', icon: '🐟', ai: 'straight', speed: 1.5, hit: 0.74,
      look: P('#2a4a6a', '#222', { hat: 'hachimaki', hatColor: '#f4f4f4', skin: '#c88a60' }), desc: '釣りたてのカツオをかついで、まっすぐ進んでくる。' },
  ] },
  { name: '福岡県', cap: '博多', region: 5, theme: 'city', chars: [
    { id: 'fo_yatai', name: '屋台帰りのほろ酔い客', icon: '🍢', ai: 'sway', speed: 1.5,
      look: P('#5a4a6a', '#222', { skin: '#f3a58e' }), desc: '屋台をハシゴしてごきげん。ふらふら揺れる。' },
    { id: 'fo_yamakasa', name: '山笠の舁き手', icon: '💪', ai: 'behind', speed: 6.2, p: { count: 3 },
      look: P('#f4f4f4', '#222', { hat: 'hachimaki', hatColor: '#3050a0' }), desc: '「オイサ！」の掛け声で、後ろから集団で駆け抜ける。' },
  ] },
  { name: '佐賀県', cap: '佐賀', region: 5, theme: 'town', chars: [
    { id: 'sa2_arita', name: '焼き物の皿を運ぶ人', icon: '🍽️', ai: 'straight', speed: 0.9, hit: 0.74, p: { manner: true },
      look: P('#3a6aa0', '#333', { hold: '🍽️' }), desc: '有田焼の大皿を運んでいる。割れ物注意、そろりそろり。' },
    { id: 'sa2_balloon', name: '気球を見上げる見物客', icon: '🎈', ai: 'straight', speed: 1.4,
      look: P('#e06040', '#3a2a1a', { hold: '🎈' }), desc: 'バルーンフェスタに夢中で、空しか見ていない。' },
  ] },
  { name: '長崎県', cap: '長崎', region: 5, theme: 'town', chars: [
    { id: 'ns_slope', name: '坂道を駆け下りる人', icon: '⛰️', ai: 'straight', speed: 3.6,
      look: P('#4a8a5a', '#222'), desc: '坂の街で勢いがついてしまい、止まれない！' },
    { id: 'ns_lantern', name: 'ランタン祭りの見物客', icon: '🐉', ai: 'random', speed: 1.3,
      look: P('#d03030', '#222', { hold: '🏮' }), desc: '色とりどりのランタンに見とれて、ふらっと動く。' },
  ] },
  { name: '熊本県', cap: '熊本', region: 5, theme: 'town', chars: [
    { id: 'km_cow', name: '放牧の牛', icon: '🐄', ai: 'straight', speed: 0.8, hit: 0.8,
      look: E('🐄', 40), desc: '阿蘇の大草原から迷い込んだ。のんびりマイペース。' },
    { id: 'km_samurai', name: '武将姿のおもてなし隊', icon: '⚔️', ai: 'charge', speed: 1.8, p: { at: 0.65 },
      look: P('#7a2a2a', '#111', { hat: 'helmet', hatColor: '#3a3a3a' }), desc: '「いざ、参る！」直前でこちらに寄ってくる。' },
  ] },
  { name: '大分県', cap: '大分', region: 5, theme: 'town', chars: [
    { id: 'oi_steam', name: '湯けむりで前が見えない人', icon: '♨️', ai: 'random', speed: 1.2,
      look: P('#a0b0c0', '#333', { hat: 'tenugui' }), desc: '別府の湯けむりで視界ゼロ。どっちへ動くか分からない。' },
    { id: 'oi_karaage', name: 'からあげを食べ歩く人', icon: '🍗', ai: 'late', speed: 1.7, p: { delay: 0.5 },
      look: P('#c08030', '#222', { hold: '🍗' }), desc: '揚げたてのからあげにご機嫌。反応がワンテンポ遅い。' },
  ] },
  { name: '宮崎県', cap: '宮崎', region: 5, theme: 'south', chars: [
    { id: 'mz_mango', name: 'マンゴー農家さん', icon: '🥭', ai: 'yield', speed: 1.6,
      look: P('#e0802a', '#333', { hat: 'kasa', hatColor: '#d8c080', skin: '#c88a60' }), desc: '完熟マンゴーのような笑顔で道を譲ってくれる。' },
    { id: 'mz_camp', name: 'キャンプ見物の野球ファン', icon: '⚾', ai: 'yield', speed: 1.5, p: { count: 4 },
      look: P('#f4f4f4', '#222', { hat: 'cap', hatColor: '#2a4a8a' }), desc: '春季キャンプのお目当ての選手を見に、ぞろぞろ歩く。' },
  ] },
  { name: '鹿児島県', cap: '鹿児島中央', region: 5, theme: 'south', chars: [
    { id: 'kg2_umbrella', name: '降灰よけの傘の人', icon: '☂️', ai: 'straight', speed: 1.3, hit: 0.78,
      look: P('#5a5a6a', '#222', { hold: '☂️' }), desc: '桜島の灰をよけるため傘をさしている。横幅に注意。' },
    { id: 'kg2_sweep', name: '火山灰を掃除する人', icon: '🧹', ai: 'hop', speed: 1.2, p: { period: 1.6 },
      look: P('#6a7a5a', '#333', { hat: 'tenugui', hold: '🧹' }), desc: 'ほうきで灰を掃きながら、左右へ行ったり来たり。' },
  ] },
  { name: '沖縄県', cap: '那覇', region: 5, theme: 'okinawa', chars: [
    { id: 'ok2_eisa', name: 'エイサーの踊り手', icon: '🥁', ai: 'hop', speed: 1.8, p: { period: 1.0 },
      look: P('#f4f4f4', '#222', { hat: 'hachimaki', hatColor: '#c03030' }), desc: '太鼓を打ち鳴らし、跳ねるように左右へ。' },
    { id: 'ok2_slow', name: 'うちなータイムの人', icon: '🌺', ai: 'late', speed: 1.0, p: { delay: 0.8 },
      look: P('#e04a6a', '#222', { skin: '#c88a60' }), desc: '「なんくるないさ〜」。何をするにもゆっくりで、反応もかなり遅め。' },
    { id: 'ok2_shisa', name: 'シーサーの置物を運ぶ人', icon: '🦁', ai: 'straight', speed: 1.1, hit: 0.76,
      look: P('#2aa0a0', '#222', { skin: '#c88a60' }), desc: '魔除けのシーサーを家に連れて帰る途中。' },
  ] },
];

// 背景の雰囲気
const THEMES = {
  town:    { walls: ['#c8b8a6', '#a9b8c4', '#d4c3a0', '#b7a3b5', '#9fb3a2', '#c9a89a'], awn: ['#d9534f', '#3a7bd5', '#2e9e6a', '#e0a030', '#8e5bb5'], tree: 'shrub', walk: '#ddd5c5' },
  city:    { walls: ['#9aa4b0', '#b8c0c8', '#7f8a96', '#c4b8a8', '#a0a8b8', '#8a96a8'], awn: ['#3a7bd5', '#d9534f', '#333a44', '#e0a030'], tree: 'shrub', walk: '#d4d2cc' },
  hokkaido: { walls: ['#b8c4d0', '#c8b8a6', '#a8b8c8'], awn: ['#3a6ab0', '#b03a3a'], tree: 'pine', walk: '#e2e2de', snow: true, pixel: true },
  snow:    { walls: ['#b8c4d0', '#c8b8a6', '#a8b8c8', '#d0c8b8', '#9fb3c2'], awn: ['#3a6ab0', '#b03a3a', '#2e7e6a'], tree: 'pine', walk: '#e2e2de', snow: true },
  kyoto:   { walls: ['#6b4a32', '#7a5638', '#5c3f2a', '#8a6a48', '#a08060'], awn: ['#2a2a3a', '#7a1e1e', '#1e3a5a'], tree: 'sakura', walk: '#d8cdb8' },
  south:   { walls: ['#f0e0c0', '#f4d0a0', '#e8f0e0', '#f8e8d0', '#d8ecf0'], awn: ['#e05a3a', '#2aa0c0', '#f0b020'], tree: 'palm', walk: '#e6dccb' },
  okinawa: { walls: ['#f4ecd8', '#e8dcc0', '#f0f0e8', '#e0d8c8'], awn: ['#c8402a', '#2aa0c0', '#f0a020'], tree: 'palm', walk: '#ece2cf' },
};

// ---------------- まとめる ----------------
const CHARS = {};
const ORDER = []; // 図鑑の並び順（共通 → 北から順に都道府県）
for (const c of COMMON) { c.pref = -1; CHARS[c.id] = c; ORDER.push(c.id); }
PREFS.forEach((pf, i) => {
  for (const c of pf.chars) { c.pref = i; CHARS[c.id] = c; ORDER.push(c.id); }
});
for (const id of ORDER) {
  const c = CHARS[id];
  c.p = c.p || {};
  if (c.hit == null) c.hit = c.ai === 'sway' ? 0.45 : 0.62;
}

window.YZ_DATA = { REGIONS, COMMON, PREFS, CHARS, ORDER, THEMES };
})();
