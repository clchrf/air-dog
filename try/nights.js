/* 「先玩玩看」：五個事先寫好的晚上，不連 AI。
   使用者打的字先分成幾類動作，再挑這一晚對應的反應；同一晚不重複。
   每個反應寫成「動作|姿勢|位置|面向|聲音」。動作只寫看得到的，不說原因。 */
(() => {
  const SPOTS = [{ name: '書桌底下', kind: 'hide', x: 24, y: 57, w: 40, h: 34 }, { name: '窗戶', kind: 'watch', x: 71, y: 7, w: 54, h: 13 }, { name: '木頭椅子', kind: 'sniff', x: 8, y: 67, w: 14, h: 34 }, { name: '那條電線', kind: 'chew', x: 73, y: 65.5, w: 48, h: 5 }];
  const PLACE = { floor: { x: 64, y: 84, h: 30 }, away: { x: 82, y: 72 } };

  /* 由上往下比對，先對到的算 */
  const KIND = [
    ['hurt', /(打|踢|揍|甩|掐|推|捏)(死|倒|了|飛)?(牠|他|它|她|狗)|踢|揍|打.{0,2}(屁股|頭|巴掌)|虐/],
    ['loud', /大聲|大叫|尖叫|大喊|吼|罵|兇|生氣|跺|拍桌|拍手|喝斥|趕|催|嚇/],
    ['walk', /散步|出門|遛|牽繩|出去走|帶(牠|他|它|她|狗).{0,3}(出去|下樓|外面)/],
    ['treat', /零食|餵|吃|食物|飯|喝水|倒水|點心|餅乾|骨頭|肉|罐頭/],
    ['toy', /玩|球|娃娃/],
    ['grab', /抱|抓|拉|拖|摸|伸手|伸出|碰|抬|牽|搔|拍拍|拍(牠|他|它|她)/],
    ['low', /蹲|坐|趴|跪|躺|彎腰|靠近|走近|走過去|過去/],
    ['away', /走開|離開|退|轉身|回房|出去|去洗|洗澡|睡|走遠|遠一點|做自己的|滑手機/],
    ['call', /叫|喊|呼|說|講|名字|過來|安慰|問|唱|口哨|噓|聊/],
    ['wait', /等|靜|不動|不理|不管|陪|看著|盯|待|沒事|發呆|深呼吸|慢慢/],
    ['look', /找|看|檢查|翻|打開|聞|聽|觀察/],
  ];
  /* 「不要摸牠」「不大聲」是安靜，不是摸和大聲 */
  const flat = t => String(t).replace(/(不要|不會|沒有|先別|先不|不去|不想|不|別|沒)(再|去|要)?(大聲|罵|打擾|打|抱|摸|抓|碰|靠近|叫|吵|催|追|拉|伸手|兇|嚇|搶|踢)(醒|到)?(牠|他|它|她)?/g, '安靜');
  const kindOf = t => (KIND.find(k => k[1].test(flat(t))) || ['other'])[0];

  /* 牠放鬆之後，每一晚共用 */
  const EASY = {
    low: '慢慢走過來，聞了聞你的手|walk|near|left|jingle', call: '走到你旁邊坐下|sit|near|left|jingle', wait: '在你旁邊趴下，下巴放在地板上|lie|near|left|sigh',
    grab: '靠著你的手，沒有躲|sit|near|left|none', loud: '耳朵往後，退到桌子旁邊|walk|floor|left|none', treat: '輕輕接過去，吃完舔了舔嘴巴|sit|near|left|none',
    toy: '把球撥回來，尾巴翹得高高的|walk|floor|left|jingle', walk: '在門口轉了兩圈，等你開門|walk|away|right|jingle', away: '跟在你後面，走幾步停一下|walk|near|left|jingle',
    look: '跟著你看，看完打了個哈欠|sit|floor|left|sigh', other: '頭歪一邊，尾巴慢慢搖|sit|near|left|none',
  };
  const EASY_MORE = ['抖了抖身體，伸了個懶腰|walk|floor|left|jingle', '在你腳邊轉了一圈，坐下來|sit|near|right|jingle', '側躺下來，露出一點肚子|lie|near|left|sigh', '眼睛慢慢閉起來，又張開|lie|near|left|none', '用鼻子頂了頂你的膝蓋|walk|near|left|none', '尾巴掃過地板，掃了好幾下|sit|floor|left|none'];
  const HURT = ['躲進書桌底下，怎麼叫都不出來|lie|spot1|right|whine', '縮在桌子最裡面，背對著你|lie|spot1|left|none', '貼著牆壁，一步一步離開你|walk|away|right|none'];
  const AFTER_HURT = ['還在桌子底下，看著你的腳|lie|spot1|right|none', '探出頭看一下，又縮回去|lie|spot1|right|sigh', '從桌子另一邊出來，離你遠遠的|walk|away|left|none', '停在門口，頭低低的|sit|away|left|none', '你一動，牠就停住|walk|away|left|none', '隔著整個房間看你|sit|away|left|sigh'];

  /* act：[文字規則, 反應, 1 放鬆／0 又緊繃／空白 不變] */
  const NIGHTS = [
    { clock: ['第 4 天　星期四', '20:52'], scene: '你剛到家，外面下雨，手上拿著濕雨傘',
      secret: { what: '濕雨傘', truth: '牠怕你手上那把會突然打開的雨傘', calm: '把雨傘拿開' },
      open: '停在房間中間，眼睛一直看著你的手|sit|floor|left|jingle',
      act: [
        [/傘.{0,6}(打開|撐|甩|舉|揮|轉|戳|靠近)|(打開|撐|甩|舉|揮|轉|拿).{0,5}傘.{0,4}(牠|他|它|她|狗|$)(?!.*(放|收|外|開))/, ['跳了一下，鑽到書桌底下|lie|spot1|right|scratch', '縮在桌子最裡面，只露出尾巴|lie|spot1|left|whine'], 0],
        [/傘.{0,8}(放|收|掛|丟|拿開|拿走|拿出|外|藏|陽台|浴室)|(放|收|掛|丟|拿走|拿開|藏).{0,8}(傘|手上|東西)|放下|收起來/, ['看著雨傘離開你的手，往前走了一步|walk|floor|left|jingle', '聞了聞空空的手，尾巴搖了一下|walk|near|left|jingle'], 1],
        [/傘/, ['伸長脖子聞了一下，傘一動就縮回去|walk|floor|left|none']],
      ],
      r: { low: '往前一步，看到你的手又停下來|walk|floor|left|none', call: '耳朵轉向你，腳沒有動|sit|floor|left|none', wait: '坐著沒動，雨傘滴水時抖了一下|sit|floor|left|none', grab: '你的手一伸過來，牠往後跳|walk|away|left|scratch', loud: '躲到書桌底下，看著你的手|lie|spot1|right|whine', treat: '聞到味道往前走，走到一半又退回去|walk|floor|right|none', toy: '看了一眼球，又轉回去看你的手|sit|floor|left|none', walk: '走到門口，離你的手遠遠的|walk|away|right|jingle', away: '等你走遠一點，牠才站起來|walk|floor|left|none', look: '跟著你看，最後還是看回你手上|sit|floor|left|none', other: '頭歪一邊，看著你手上|sit|floor|left|none' },
      more: ['水滴到地上，牠往後退一步|walk|away|left|none', '舔了舔嘴巴，眼睛沒離開你的手|sit|floor|left|none', '繞了一大圈，走到你的另一邊|walk|near|right|none', '傘碰到桌腳，牠整個身體低下去|lie|floor|left|scratch', '聞了聞地上的水，抬頭看你手上|walk|near|left|none', '坐得直直的，離你三步遠|sit|away|left|sigh'],
      yes: /傘/, near: /怕|嚇|手|水|滴|濕|雨|雷/,
      clue: ['牠一出現就看著你的手，你手上是雨傘', '你把雨傘拿開之後，牠才往前走'], card: '手上有雨傘時，牠會離你遠一點', end: '走過來，在你腳邊趴下|lie|near|left|sigh' },

    { clock: ['第 5 天　星期五', '18:40'], scene: '你今天走路回家，機車借給朋友了',
      secret: { what: '機車聲', truth: '牠每天都先聽到你的機車聲，今天還在等那個聲音', calm: '讓牠聽到熟悉的聲音' },
      open: '看了你一眼，又跑回窗戶下面坐好|sit|spot2|right|jingle',
      act: [
        [/鑰匙|安全帽|(學|模仿|發出|放|播).{0,8}(車|引擎|噗|轟)|噗噗|轟轟|騎回來|(機車|摩托車).{0,4}(回來|牽回)/, ['尾巴大力搖，跑過來聞你的鞋子|walk|near|left|jingle', '在你腳邊繞來繞去|walk|near|right|jingle'], 1],
        [/機車|摩托|引擎|車/, ['站起來看窗戶，又回頭看你|walk|spot2|left|none', '耳朵一下子豎起來，朝著樓下|sit|spot2|right|none']],
        [/窗|外面|樓下|聽/, ['跟你一起抬頭，耳朵朝著樓下|sit|spot2|right|none', '前腳搭上牆壁，伸長脖子|up|spot2|right|scratch']],
      ],
      r: { low: '過來聞一下你的手，又走回窗邊|walk|spot2|right|jingle', call: '回頭看你，耳朵還朝著窗外|sit|spot2|left|none', wait: '樓下有車經過，牠馬上站起來|walk|spot2|right|jingle', grab: '讓你碰了兩下，脖子還是伸向窗戶|sit|spot2|right|none', loud: '低著頭，慢慢走回窗戶下面|walk|spot2|right|none', treat: '吃得很快，吃完又回到窗邊|walk|spot2|right|none', toy: '球滾過去，牠沒有追，耳朵豎得高高的|sit|spot2|right|none', walk: '走到門口，停下來聽樓下|walk|away|right|jingle', away: '沒有跟過去，還是坐在窗戶下面|sit|spot2|right|none', look: '跟著你走一圈，最後停在窗戶下面|walk|spot2|right|jingle', other: '看看你，又看看窗戶|sit|spot2|left|none' },
      more: ['遠遠有引擎聲，牠的前腳搭上牆壁|up|spot2|right|scratch', '車聲過去了，牠慢慢坐下來|sit|spot2|right|sigh', '看著門口，再看著窗戶|sit|floor|right|none', '聞了聞你的鞋子，又抬頭聽|walk|near|right|none', '趴在窗戶下面，耳朵一直在動|lie|spot2|right|none', '哼了一小聲，看著樓下|sit|spot2|right|whine'],
      yes: /機車|摩托|引擎|車聲|車子的聲|(等|聽).{0,6}車/, near: /等|窗|外面|聲|樓下|車|朋友|聽/,
      clue: ['你人已經在家了，牠還是跑回窗戶下面', '一聽到熟悉的聲音，牠就跑過來了'], card: '每天傍晚，牠會在窗邊聽你的機車聲', end: '離開窗邊，走過來趴下|lie|near|left|sigh' },

    { clock: ['第 6 天　星期六', '21:15'], scene: '你在收衣服，襪子只找到一隻',
      secret: { what: '你的襪子', truth: '牠把你的襪子藏在書桌底下，不讓你靠近', calm: '拿別的東西跟牠換' },
      open: '趴在書桌底下，看著你走過來|lie|spot1|right|none',
      act: [
        [/換|另一隻|送(牠|他|它|她)|留給|不要了|給(牠|他|它|她).{0,3}襪|襪.{0,4}(給|送)(牠|他|它|她)/, ['叼著一隻襪子走出來，放在你腳邊|walk|near|left|jingle', '看著你，把襪子往前推了一點|sit|near|left|none'], 1],
        [/襪/, ['你一說話，牠把身體壓得更低|lie|spot1|right|none', '把一團東西往身體下面撥|lie|spot1|right|scratch']],
        [/桌|靠近|走近|過去|搶|撿|翻|搬|手電筒|下面|底下/, ['身體往前擋住，喉嚨低低地響|lie|spot1|right|none', '叼起一團東西，換到更裡面的角落|lie|spot1|left|scratch']],
      ],
      r: { low: '抬起眼睛看你，身體一點都沒移開|lie|spot1|right|none', call: '尾巴敲了兩下地板，沒有出來|lie|spot1|right|none', wait: '過了一下，桌下傳來小小的咬東西聲|lie|spot1|left|scratch', grab: '往裡面縮，前腳壓住一團東西|lie|spot1|right|none', loud: '叼起一團東西，縮到最裡面|lie|spot1|left|whine', treat: '伸長脖子吃掉，身體還在原地|lie|spot1|right|none', toy: '看著球滾過去，前腳沒有離開那團東西|lie|spot1|right|none', walk: '走出來兩步，又跑回桌子底下|lie|spot1|right|jingle', away: '你一走遠，桌下就有翻東西的聲音|lie|spot1|left|scratch', look: '你一低頭看，牠就把頭壓低|lie|spot1|right|none', other: '看著你，前腳往身體下面收|lie|spot1|right|none' },
      more: ['牠的身體旁邊，露出一小截布|lie|spot1|right|none', '換了個姿勢，還是擋在同一個地方|lie|spot1|left|none', '聞了聞身體下面，又抬頭看你|lie|spot1|right|none', '你往旁邊走，牠的頭也跟著轉|lie|spot1|left|none', '嘴邊沾著一點線頭|sit|spot1|right|none', '長長嘆了一口氣，沒有移開|lie|spot1|right|sigh'],
      yes: /襪/, near: /藏|顧|護|守|搶|東西|衣服|玩具|咬|寶/,
      clue: ['你走過來的時候，牠趴在桌下沒有移開', '你不搶的時候，牠自己把襪子叼出來了'], card: '牠會把有你味道的東西藏在書桌底下', end: '趴在你腳邊，下巴放在襪子上|lie|near|left|sigh' },

    { clock: ['第 7 天　星期日', '22:05'], scene: '你剛從朋友家吃完飯回來',
      secret: { what: '別的動物的味道', truth: '牠聞到你身上有朋友家那隻貓的味道', calm: '讓牠慢慢聞' },
      open: '跑過來，鼻子貼著你的褲管|walk|near|left|jingle',
      act: [
        [/換.{0,4}(褲|衣)|洗澡|洗手|沖|脫|(讓|給)(牠|他|它|她).{0,3}聞|聞(個)?夠|(褲|衣).{0,5}(換|脫|洗)/, ['從頭聞到腳，打了個噴嚏，坐下來|sit|near|left|sigh', '最後聞了一次，轉身走去喝水|walk|floor|right|jingle'], 1],
        [/褲|衣|毛|鞋|聞|味/, ['鼻子跟著你的褲管走，你停牠也停|walk|near|left|none', '在同一個地方聞了很久|walk|near|right|none']],
      ],
      r: { low: '聞你的膝蓋，再聞你的袖子|walk|near|left|none', call: '沒有抬頭，鼻子還貼在你腿上|walk|near|left|none', wait: '從左腳聞到右腳，又聞回左腳|walk|near|right|none', grab: '聞了聞你的手，馬上又回到褲管|walk|near|left|none', loud: '退後兩步，鼻子還在動|walk|floor|left|none', treat: '沒有看零食，先聞拿零食的那隻手|walk|near|left|none', toy: '球停在旁邊，牠還在聞你的鞋子|walk|near|left|none', walk: '跟到門口，邊走邊聞你的腳|walk|away|right|jingle', away: '緊緊跟在後面，鼻子快碰到你的褲子|walk|near|left|jingle', look: '順著你走過的地板，一路聞過去|walk|floor|right|none', other: '抬頭看你一眼，又低頭聞|walk|near|left|none' },
      more: ['在你褲管上找到一根白色的毛，停了很久|walk|near|left|none', '用身體在你腿上來回蹭|walk|near|right|jingle', '聞完你的包包，又繞到你後面|walk|near|right|none', '連打兩個噴嚏，又湊回來|sit|near|left|none', '跑去聞門口的鞋子，再看看你|walk|away|left|jingle', '鼻子動個不停，尾巴停在半空中|sit|near|left|none'],
      yes: /貓|(別|其他|另).{0,5}(狗|動物|寵物)|(狗|動物|寵物).{0,5}(味|毛)/, near: /味|聞|朋友|毛|食物|吃|褲|鞋|飯/,
      clue: ['牠一過來先聞褲管，沒有先看你的臉', '聞清楚之後，牠就不再跟著你的褲管'], card: '你去過有動物的地方，牠會先聞很久', end: '靠著你的褲管趴下，尾巴慢慢掃地|lie|near|left|sigh' },

    { clock: ['第 8 天　星期一', '19:20'], scene: '你剛到家，今天很累，直接坐到書桌前',
      secret: { what: '每天的散步', truth: '平常你到家會先帶牠出門，牠在等這件事', calm: '站起來，往門口走' },
      open: '走到你旁邊，又走回門口|walk|away|right|jingle',
      act: [
        [/散步|出門|遛|牽繩|鞋|出去走|下樓|走到門|往門|開門|帶(牠|他|它|她|狗).{0,3}(出去|外面)/, ['你一往門口走，牠就轉了兩圈|walk|away|right|jingle', '坐得好好的，等你開門|sit|away|right|jingle'], 1],
        [/繼續|工作|電腦|筆電|打字|加班|休息/, ['把下巴放到你腿上，眼睛看著門口|sit|near|right|none', '走回門口，背對你坐下|sit|away|right|sigh']],
      ],
      r: { low: '站起來就往門口走，回頭等你|walk|away|left|jingle', call: '跑過來，又轉頭跑向門口|walk|away|right|jingle', wait: '在你和門口中間，來來回回走|walk|floor|right|jingle', grab: '讓你碰了一下，腳已經朝著門口|walk|floor|right|none', loud: '走回門口，背對你趴下|lie|away|right|sigh', treat: '吃掉零食，又走回門口|walk|away|right|none', toy: '叼起球，跑到門口放下|walk|away|right|jingle', walk: '在門口轉了一圈，看著你|walk|away|left|jingle', away: '你一站起來，牠馬上跑在你前面|walk|away|right|jingle', look: '你看哪裡，牠都只看著門|sit|away|right|none', other: '坐在門口，尾巴掃了兩下地板|sit|away|left|none' },
      more: ['用鼻子頂了頂你脫下來的鞋子|walk|away|right|none', '站在門前，前腳搭上門板|up|away|right|scratch', '看看掛著的牽繩，再看看你|sit|away|left|none', '在門口趴下，長長嘆了一口氣|lie|away|right|sigh', '哼了兩聲，聲音很小|sit|away|left|whine', '走過來碰一下你的腳，又回門口|walk|away|right|jingle'],
      yes: /散步|出門|出去|遛|尿|廁所|走走/, near: /門|無聊|玩|等|陪|運動|外面/,
      clue: ['牠走到你旁邊，又走回門口', '你一往門口走，牠就轉起圈來'], card: '你到家之後，牠會先等出門散步', end: '看你拿起鞋子，乖乖坐在門口|sit|away|left|jingle' },
  ];

  const mv = s => { const [line, pose, place, face, snd] = s.split('|'); return { line, pose, place, face, snd }; };
  function start(n) {
    const N = NIGHTS[n];
    return { n, easy: false, eased: false, hurt: 0, used: new Set([N.open]), G: { ok: true, spots: SPOTS, floor: PLACE.floor, away: PLACE.away, scene: N.scene, secret: N.secret, clock: N.clock, open: mv(N.open) } };
  }
  function react(st, text) {
    const N = NIGHTS[st.n], t = flat(text), kind = kindOf(text);
    const take = (...lists) => { const s = lists.flat().find(x => x && !st.used.has(x)); if (s) st.used.add(s); return s; };
    if (kind === 'hurt') { st.hurt = 2; st.easy = false; return mv(take(HURT, AFTER_HURT)); }
    if (st.hurt > 0) { st.hurt--; return mv(take(AFTER_HURT, N.more)); }
    const a = N.act.find(x => x[0].test(t));
    if (a && !(st.easy && a[2] === undefined)) {
      const s = take(a[1]);
      if (a[2] === 1) st.easy = st.eased = true;
      if (a[2] === 0) st.easy = false;
      if (s) return mv(s);
    }
    return mv(st.easy ? take(EASY[kind], EASY_MORE) : take(N.r[kind], N.more));
  }
  function guess(st, text) {
    const N = NIGHTS[st.n];
    return { hit: N.yes.test(text) ? 'yes' : N.near.test(text) ? 'near' : 'no', clue: N.clue[+st.eased], card: N.card, end: mv(N.end) };
  }
  globalThis.AirNights = { NIGHTS, HURT, AFTER_HURT, EASY, EASY_MORE, start, react, guess, kindOf };
})();
