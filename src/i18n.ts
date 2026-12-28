import { armReach, bucketVolume, cargoCapacity, digSeconds, driveSpeed, metalRate, trashClearance } from './game/tuning';
import type { TreasureKind, UpgradeId, Wild } from './contracts';

export type Lang = 'zh' | 'en';
const KEY = 'trash-mountain.lang';

const zh = {
  htmlLang: 'zh-Hant', title: '還山', pitch: '開著挖土機，把垃圾一鏟一鏟挖走，<br>讓整座山活過來。',
  start: '開始清理', restart: '重新開始', confirm: '確定重來？舊進度會清掉', resumeSave: '繼續清理',
  keyDrive: '開車', keyCab: '轉駕駛艙', space: '空白鍵', keyDig: '挖，可以按住', keyUnload: '在回收站卸料', wheel: '滾輪', zoom: '拉近拉遠',
  touchDrive: '按住畫面拖曳，往哪拖就往哪開', touchDig: '按住「挖」連續開挖', touchZoom: '雙指縮放',
  mountain: '整座山的復原進度', menu: '選單', hopper: '後斗', upgrades: '升級', closeShop: '關閉升級', station: '回收站', dig: '挖', unload: '卸料',
  paused: '暫停', back: '回到山上', tow: '拖回最近的回收站', quality: '畫質', high: '精緻', low: '流暢', sfx: '音效', music: '音樂', language: '語言', toTitle: '回標題畫面', saveNote: '進度會自動存在這個瀏覽器裡。',
  endTitle: '山回來了', wander: '在山上逛逛', restored: '已復原', maxed: '已滿級',
  tipUnload: '按 <kbd>F</kbd> 卸料換錢', tipFull: '後斗滿了，開回回收站', tipDrive: '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 開到垃圾堆旁邊', tipDig: '白圈是落點，按住 <kbd class="wide">空白鍵</kbd> 開挖', tipBuy: '錢夠了，按 <kbd>U</kbd> 買第一個升級',
  touchTipUnload: '按「卸料」換錢', touchTipDrive: '按住畫面拖曳，開到垃圾堆旁邊', touchTipDig: '白圈是落點，按住「挖」', touchTipBuy: '錢夠了，按「升級」買第一個',
  revived: '恢復生機', animals: '動物開始搬回來了', allGreen: '整座山都綠了', barrier: '封鎖線解除', saveError: '這個瀏覽器不讓我存檔，關掉分頁進度會不見',
  pad: '卸 料 區',
  museum: '山的博物館', museumSign: '山的博物館', closeMuseum: '關閉博物館', unknown: '還沒找到', unknownStory: '它還埋在山上的某個地方。', museumHint: '挖到的寶物都會送來這裡。山腳有一座露天博物館，可以開過去看。',
  museumFull: '全部找到了', museumFullSub: '這座山的故事，完整了',
  dogNew: '新夥伴', dogName: '阿黃來了', dogSub: '牠聞得到埋在垃圾裡的寶物', woof: '汪！',
  rain: '垃圾雨', rainSmall: '小心頭上', rainSub: '每一袋都值錢，開過去接', truck: '黃金垃圾車', truckSmall: '有車經過', truckSub: '它沿路掉金袋，快去撿', perfect: '一袋不漏',
  otterName: '水獺搬來了', otterSub: '溪水被垃圾壩堵住了，挖開藍光下的壩', monkeyName: '猴子跳上車', monkeySub: '牠會撿垃圾丟進你的後斗', beesName: '蜜蜂跟來了', beesSub: '你開過的地方會開花，花夠多就有蜂蜜',
  squeak: '啾啾！', dam: '水壩', damSmall: '壩挖開了', damBig: '溪水沖下山', damSub: '水會把兩岸的垃圾一起帶走', honey: '蜂蜜',
  corridor: '動物的路', corridorSmall: '路挖通了', corridorSub: '牠們走的，就是你挖的那條路',
  catHint: '石虎媽媽想帶孩子過去。沿著腳印挖出一條路', catBig: '石虎回家', bearHint: '黑熊媽媽想帶孩子過去。沿著腳印挖出一條路', bearBig: '黑熊過山', serowHint: '野山羊一家想過去。沿著蹄印挖出一條路', serowBig: '山羊上山',
  fact: '小知識', wild: '山上的動物', wildUnknownNote: '牠還沒搬回來。繼續清理，牠會出現的。', wildUnknown: '還沒遇到',
  summit: '山頂', stirSmall: '還沒結束', stirBig: '山頂在動', stirSub: '最後一堆垃圾好像醒了，上去看看',
  heap: '垃圾大魔王', heapSmall: '最後一堆垃圾', heapSub: '躲開紅圈，等牠累了再挖', layerSmall: '扒掉一層了', layerBig: '再來', layerSub: '底下好像有東西在發光',
  freeSmall: '原來是', freeBig: '山神', freeSub: '牠被垃圾埋住，睡了好多年', stuck: '卡住了！',
  tipBack: '地面在動，往後退一點', tipDodge: '躲開紅圈和輪胎', tipPeel: '牠累了！靠過去，按住 <kbd class="wide">空白鍵</kbd> 扒垃圾', touchTipPeel: '牠累了！靠過去，按住「挖」扒垃圾', tipBell: '開到銅鐘前面，按 <kbd class="wide">空白鍵</kbd> 敲鐘', touchTipBell: '開到銅鐘前面，按「挖」敲鐘', bell: '銅鐘', dong: '噹——',
  tale1: '鐘聲響了，跟從前每一年的春天一樣。', tale2: '花又開了，松樹又長高了。', tale3: '石虎和黑熊走過你挖的路，水獺守著溪。', tale4: '山下，最後搬走的那戶人家，抬起了頭。', skip: '跳過', past: '你來之前',
};
export type Key = keyof typeof zh;
const en: Record<Key, string> = {
  htmlLang: 'en', title: 'Green Again', pitch: 'Dig the garbage away, one scoop at a time,<br>and bring a whole mountain back to life.',
  start: 'Start cleaning', restart: 'New game', confirm: 'Erase the old save?', resumeSave: 'Continue',
  keyDrive: 'Drive', keyCab: 'Turn cab', space: 'Space', keyDig: 'Dig (hold)', keyUnload: 'Unload at a station', wheel: 'Scroll', zoom: 'Zoom',
  touchDrive: 'Drag anywhere to drive that way', touchDig: 'Hold Dig to keep digging', touchZoom: 'Pinch to zoom',
  mountain: 'Mountain restoration progress', menu: 'Menu', hopper: 'Hopper', upgrades: 'Upgrades', closeShop: 'Close upgrades', station: 'Station', dig: 'Dig', unload: 'Unload',
  paused: 'Paused', back: 'Back to work', tow: 'Tow to nearest station', quality: 'Graphics', high: 'Detailed', low: 'Smooth', sfx: 'Sound', music: 'Music', language: 'Language', toTitle: 'Title screen', saveNote: 'Progress saves automatically in this browser.',
  endTitle: 'Green Again', wander: 'Wander around', restored: 'Restored', maxed: 'Max',
  tipUnload: 'Press <kbd>F</kbd> to sell your load', tipFull: 'Hopper full. Drive to a station', tipDrive: '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Drive up to the garbage', tipDig: 'Hold <kbd class="wide">Space</kbd> to dig at the white ring', tipBuy: 'Press <kbd>U</kbd> to buy your first upgrade',
  touchTipUnload: 'Tap Unload to sell your load', touchTipDrive: 'Drag to drive up to the garbage', touchTipDig: 'Hold Dig to scoop at the white ring', touchTipBuy: 'Tap Upgrades to buy your first one',
  revived: 'Back to life', animals: 'The animals are moving back in', allGreen: 'The whole mountain is green', barrier: 'Barrier lifted', saveError: 'This browser blocks saving. Progress is lost when you close the tab',
  pad: 'UNLOAD',
  museum: 'Mountain Museum', museumSign: 'MOUNTAIN MUSEUM', closeMuseum: 'Close museum', unknown: 'Not found yet', unknownStory: 'It is still buried somewhere on the mountain.', museumHint: 'Everything you dig up ends up here. Visit the open-air museum at the foot of the mountain.',
  museumFull: 'Collection complete', museumFullSub: 'Now the whole story can be told',
  dogNew: 'New friend', dogName: 'Meet Biscuit', dogSub: 'This nose can smell buried treasure', woof: 'Woof!',
  rain: 'Garbage Rain', rainSmall: 'Look up', rainSub: 'Every bag is worth money. Go catch them', truck: 'The Golden Truck', truckSmall: 'Passing by', truckSub: 'It drops bags of gold. Go get them', perfect: 'Not one missed',
  otterName: 'An otter moves in', otterSub: 'Garbage dams block the stream. Dig out the one in the blue light', monkeyName: 'A monkey hops on', monkeySub: 'It picks up garbage and throws it in your hopper', beesName: 'Bees tag along', beesSub: 'Flowers grow where you drive. Enough of them make honey',
  squeak: 'Squeak!', dam: 'Dam', damSmall: 'The dam is gone', damBig: 'Here Comes the Water', damSub: 'It takes the garbage on both banks along', honey: 'Honey',
  corridor: 'Wildlife way', corridorSmall: 'The way is clear', corridorSub: 'They walk the very path you dug',
  catHint: 'A leopard cat wants to bring her kittens across. Dig along the paw prints', catBig: 'The Cats Go Home', bearHint: 'A black bear wants to bring her cubs across. Dig along the paw prints', bearBig: 'The Bears Cross', serowHint: 'A family of serows wants to cross. Dig along the hoof prints', serowBig: 'The Serows Climb',
  fact: 'Did you know?', wild: 'Animals of the mountain', wildUnknownNote: 'It has not moved back yet. Keep cleaning and it will.', wildUnknown: 'Not met yet',
  summit: 'Summit', stirSmall: 'Not over yet', stirBig: 'The Summit Stirs', stirSub: 'The last heap of garbage is waking up. Go and see',
  heap: 'The Garbage King', heapSmall: 'One last heap', heapSub: 'Dodge the red rings. Dig when it gets tired', layerSmall: 'One layer off', layerBig: 'Keep Going', layerSub: 'Something is glowing underneath',
  freeSmall: 'It was', freeBig: 'The Mountain Spirit', freeSub: 'Asleep under the garbage for years', stuck: 'Stuck!',
  tipBack: 'The ground is moving. Back up a little', tipDodge: 'Dodge the red rings and the tires', tipPeel: 'It is tired! Get close and hold <kbd class="wide">Space</kbd>', touchTipPeel: 'It is tired! Get close and hold Dig', tipBell: 'Drive up to the bell and press <kbd class="wide">Space</kbd>', touchTipBell: 'Drive up to the bell and tap Dig', bell: 'Bell', dong: 'Dong',
  tale1: 'The bell rings, the way it did every spring.', tale2: 'The flowers are back, and the pines are growing.', tale3: 'Cats and bears walk the paths you dug. The otter minds the stream.', tale4: 'Down in the valley, the last family to leave looks up.', skip: 'Skip', past: 'Before you came',
};
const ZONES: Record<Lang, [name: string, subtitle: string][]> = {
  zh: [['山腳草原', '一切從這裡開始'], ['溪谷', '讓溪水重新看得見底'], ['松林坡', '松樹等這一天很久了'], ['高山花田', '種子還活在垃圾底下'], ['山頂', '最後一鏟']],
  en: [['Foothill Meadow', 'It all starts here'], ['Stream Valley', 'Let the water run clear'], ['Pine Slope', 'The pines have waited long enough'], ['Alpine Garden', 'Seeds still live under the trash'], ['The Summit', 'One last scoop']],
};
const UPGRADES: Record<Lang, Record<UpgradeId, { name: string; blurb: string }>> = {
  zh: {
    bucket: { name: '鏟斗', blurb: '一鏟更多，後斗也裝得更多' }, engine: { name: '引擎', blurb: '跑得更快，少花時間在路上' }, tracks: { name: '履帶', blurb: '爬坡不減速，能壓過更厚的垃圾' },
    arm: { name: '手臂', blurb: '伸得更遠，動作更快' }, magnet: { name: '磁鐵', blurb: '挖掘時順便吸出金屬換錢' },
  },
  en: {
    bucket: { name: 'Bucket', blurb: 'Bigger scoops, bigger hopper' }, engine: { name: 'Engine', blurb: 'Less time on the road' }, tracks: { name: 'Tracks', blurb: 'Climb faster, cross deeper trash' },
    arm: { name: 'Arm', blurb: 'Longer reach, quicker digs' }, magnet: { name: 'Magnet', blurb: 'Pulls out metal to sell as you dig' },
  },
};
const EFFECTS: Record<Lang, Record<UpgradeId, (n: number) => string>> = {
  zh: {
    bucket: (n) => `單鏟 ${bucketVolume[n]}・載量 ${cargoCapacity[n]} m³`, engine: (n) => `最高速 ${driveSpeed[n]} m/s`, tracks: (n) => `可壓過 ${trashClearance[n]} m・上坡保速 ${n * 20}%`,
    arm: (n) => `臂長 ${armReach[n]} m・每鏟 ${digSeconds[n]} 秒`, magnet: (n) => (metalRate[n] ? `金屬 +${metalRate[n]} 元/m³` : '尚未裝磁鐵'),
  },
  en: {
    bucket: (n) => `Scoop ${bucketVolume[n]}, holds ${cargoCapacity[n]} m³`, engine: (n) => `Top speed ${driveSpeed[n]} m/s`, tracks: (n) => `Crosses ${trashClearance[n]} m, hills ${n * 20}%`,
    arm: (n) => `Reach ${armReach[n]} m, ${digSeconds[n]} s a dig`, magnet: (n) => (metalRate[n] ? `Metal +${metalRate[n]} per m³` : 'No magnet yet'),
  },
};
/** Names fit after 「挖到」 and "Found". Each story stands on its own; read by number they tell how the mountain was lost. */
const FINDS: Record<Lang, Record<TreasureKind, { name: string; story: string }>> = {
  zh: {
    tv: { name: '映像管電視', story: '垃圾場啟用那天，全村擠在雜貨店看它轉播剪綵。鎮長說：「這座山只借三年。」' },
    bike: { name: '郵差的腳踏車', story: '郵差每天騎它送信上山。後來路被垃圾堵住，他把車停在這裡，再也沒有騎走。' },
    fridge: { name: '老冰箱', story: '門上還貼著一張紙條：「溪水不能喝了，記得先煮開。」' },
    robot: { name: '鐵皮機器人', story: '溪谷裡有過一間玩具工廠。工廠關門那天，最後一批機器人沒有人來領。' },
    guitar: { name: '木吉他', story: '琴身刻著「溪谷音樂會，第十二屆」。之後沒有第十三屆了。' },
    chest: { name: '時光寶箱', story: '全村孩子的時光膠囊。最多人寫下的願望，是明年還能在溪裡抓魚。' },
    phone: { name: '還在響的手機', story: '九十九通未接來電，全是護林員打的：「松樹在枯，請派人來看看。」' },
    camera: { name: '底片相機', story: '底片還洗得出來，三十六張全是同一棵松樹，一年拍一張。最後一張只剩垃圾。' },
    clock: { name: '老掛鐘', story: '指針停在四點十分。那天下午，最後一戶人家搬下了山。' },
    typewriter: { name: '打字機', story: '紙上是一封抗議信，開頭寫著：「花田不是空地。」信只打了一半，沒有寄出去。' },
    globe: { name: '小學的地球儀', story: '有個學生用紅筆圈起這座山，在旁邊寫：「全世界最漂亮的地方。」' },
    radio: { name: '收音機', story: '一轉開還有聲音，停在很久以前的天氣預報：「明天，山上放晴。」' },
    fossil: { name: '恐龍頭骨', story: '七千萬年前，牠就住在這裡。這座山等過更久的時間，它等得起。' },
    ufo: { name: '迷你飛碟', story: '艙門上貼著公告：「地球觀光團暫停出團。原因：景點太髒。」看來可以恢復了。' },
    bell: { name: '山頂的銅鐘', story: '以前每年春天，村裡的人都會上山敲一次鐘。下一次，換你來敲。' },
  },
  en: {
    tv: { name: 'an old TV', story: 'The whole village watched the dump open on this set. “We are only borrowing the mountain for three years,” said the mayor.' },
    bike: { name: 'the mail bike', story: 'The mail went up the mountain on this bike every day. Then garbage blocked the road, and it was left right here.' },
    fridge: { name: 'a vintage fridge', story: 'A note is still stuck to the door: “Stream water is not safe any more. Boil it first.”' },
    robot: { name: 'a tin robot', story: 'There used to be a toy factory in the valley. When it closed, nobody came for the last batch of robots.' },
    guitar: { name: 'a guitar', story: 'Carved on the side: “Stream Valley Concert, 12th year.” There was no 13th.' },
    chest: { name: 'a time capsule', story: 'Wishes from every child in the village. The most common one: to catch fish in the stream again next year.' },
    phone: { name: 'a ringing phone', story: '99 missed calls, all from the forest ranger: “The pines are dying. Please send someone.”' },
    camera: { name: 'a film camera', story: 'The film survived. 36 photos of the same pine, one a year. The last one shows only garbage.' },
    clock: { name: 'a pendulum clock', story: 'It stopped at ten past four, the afternoon the last family moved down the mountain.' },
    typewriter: { name: 'a typewriter', story: 'A letter of protest is still in it: “The meadow is not empty land.” It ends halfway. It was never sent.' },
    globe: { name: 'the school globe', story: 'A pupil circled this mountain in red and wrote next to it: “The most beautiful place in the world.”' },
    radio: { name: 'a radio', story: 'It still plays. It is stuck on a weather report from long ago: “Tomorrow, clear skies on the mountain.”' },
    fossil: { name: 'a dinosaur skull', story: 'This one lived here 70 million years ago. The mountain has waited longer than this before.' },
    ufo: { name: 'a tiny UFO', story: 'A notice on the hatch: “Earth tours suspended. Reason: too dirty.” Time to book again.' },
    bell: { name: 'the summit bell', story: 'Every spring the villagers climbed up to ring it once. Next time, it is your turn.' },
  },
};
/** One true thing to take home from every find. Sources are in docs/FACTS.md; change both together. */
const FACTS: Record<Lang, Record<TreasureKind, string>> = {
  zh: {
    tv: '買新電視時，店家要免費收走一台舊的。沒有買新的，也可以找清潔隊預約來載，同樣免費。',
    bike: '舊鋼鐵可以熔掉重做。用回收的鋼，比從鐵礦開始煉省下六成以上的能源。',
    fridge: '老冰箱裡有冷媒，自己拆開會漏出來污染環境。整台完整交給店家或清潔隊，才能安全處理。',
    robot: '玩具丟掉前，先拿出電池。鋰電池混進垃圾車，一壓破就可能起火，要另外回收。',
    guitar: '還能用的東西，先修理、送人或賣掉，最後才是回收。東西用得越久，垃圾就越少。',
    chest: '雨水流過垃圾，會帶出裡面的化學物質，變成「滲出水」。掩埋場底部要鋪防水層，才能擋住它。',
    phone: '全世界在 2022 年丟掉六千兩百萬公噸電子垃圾，有紀錄妥善回收的只有兩成二。',
    camera: '底片是塑膠做的。塑膠在大自然裡很難真的消失，常常只是碎成越來越小的塊。',
    clock: '常聽說寶特瓶要 450 年才會分解，其實沒有人真的量過。科學家只能說，可能要好幾百年。',
    typewriter: '紙可以回收再做成紙。做一張再生紙，大約只要用全新木漿做紙的六成能源。',
    globe: '台灣每年回收超過三百五十萬台舊家電，包括電視、冰箱、洗衣機和冷暖氣機。',
    radio: '壞掉的小電器也是電子垃圾。2022 年平均每個人製造了 7.8 公斤，大約是一顆保齡球那麼重。',
    fossil: '骨頭被泥沙埋住，要過很久才會變成化石。今天埋進土裡的塑膠，以後的人也可能挖得到。',
    ufo: '鋁可以回收再用。用回收的鋁做東西，比從礦石開始煉省下大約九成的能源。',
    bell: '爬山時，把自己的垃圾全部帶下山，果皮也一樣。山上沒有垃圾車，留下來的就會一直在那裡。',
  },
  en: {
    tv: 'In Taiwan, a shop that sells you a new TV must take the old one for free. No new TV? The city collects it, also for free.',
    bike: 'Old steel can be melted and used again. That takes at least 60% less energy than starting from iron ore.',
    fridge: 'Old fridges hold cooling gas that pollutes when it leaks. Never take one apart. Hand it in whole.',
    robot: 'Take the batteries out before you throw a toy away. A lithium battery crushed in a garbage truck can start a fire.',
    guitar: 'Repair it, give it away or sell it. Recycling comes last. The longer things are used, the less garbage there is.',
    chest: 'Rain that runs through garbage picks up chemicals. This is called leachate. Landfills need a sealed floor to hold it back.',
    phone: 'The world threw away 62 million tonnes of electronics in 2022. Only 22% is known to have been properly recycled.',
    camera: 'Film is plastic. In nature, plastic hardly ever goes away. Often it only breaks into smaller and smaller pieces.',
    clock: 'People say a plastic bottle takes 450 years to break down. Nobody has measured it. Scientists only say it may take hundreds of years.',
    typewriter: 'Paper can become paper again. Recycled paper takes about 60% of the energy of paper made from new wood pulp.',
    globe: 'Taiwan recycles more than 3.5 million old TVs, fridges, washing machines and air conditioners every year.',
    radio: 'Small broken gadgets are electronic waste too. In 2022 it came to 7.8 kg per person, about as heavy as a bowling ball.',
    fossil: 'Bones buried in mud take a very long time to become fossils. People of the future may dig up our plastic as well.',
    ufo: 'Aluminum can be recycled. Making things from recycled aluminum takes about 90% less energy than starting from ore.',
    bell: 'Carry all your garbage back down the mountain, fruit peel too. No garbage truck comes up here. What you leave stays.',
  },
};
/** Nature notes. Sources are in docs/FACTS.md as well. */
const NOTES: Record<Lang, Record<Wild, { name: string; note: string }>> = {
  zh: {
    otter: { name: '歐亞水獺', note: '台灣只剩金門還有穩定的族群，已經瀕臨絕種。水路斷掉時，牠得爬上馬路換水域，常常被車撞。溪流連得起來，牠才活得下去。' },
    cat: { name: '石虎', note: '住在淺山的瀕危野貓，耳朵背後有白斑。馬路切開牠的家，過馬路很危險。加拿大班夫公園蓋了動物通道和圍籬，動物車禍少了八成以上。' },
    monkey: { name: '台灣獼猴', note: '只有台灣才有的猴子。牠把果子塞進頰囊帶走，最遠能把種子帶到四百公尺外。遇到牠要記得：不餵食、不接觸、不干擾。' },
    bear: { name: '台灣黑熊', note: '台灣唯一的原生熊，胸前有 V 字。食物八成以上是植物。有人在一坨熊大便裡找到一萬七千多顆種子，牠一邊走，一邊幫森林播種。' },
    bees: { name: '蜜蜂', note: '全世界四分之三以上的糧食作物，多少要靠蜜蜂這類動物傳花粉。在陽台種幾盆會開花的植物，就能幫上牠們。' },
    serow: { name: '台灣野山羊', note: '也叫長\u2060鬃山羊。山羊和牛是親戚，都屬於牛\u2060科，角一輩子不會脫落。牠是台灣唯一的野生牛\u2060科動物，陡峭的岩壁也走得過去。' },
  },
  en: {
    otter: { name: 'Eurasian Otter', note: 'In Taiwan, only the island of Kinmen still has a stable group. When waterways are cut off, otters must cross roads, and many are hit by cars.' },
    cat: { name: 'Leopard Cat', note: 'An endangered wild cat of the low hills, with white spots behind its ears. Roads cut its home apart. In Banff, Canada, animal crossings and fences cut crashes with wildlife by over 80%.' },
    monkey: { name: 'Formosan Macaque', note: 'Found only in Taiwan. It carries fruit in its cheeks and can take seeds over 400 meters away. If you meet one, do not feed, touch or disturb it.' },
    bear: { name: 'Formosan Black Bear', note: 'The only bear native to Taiwan, with a V on its chest. Over 80% of its food is plants. One dropping held more than 17,000 seeds, so it plants the forest as it walks.' },
    bees: { name: 'Bees', note: 'More than three quarters of the world\'s food crops depend at least partly on animals such as bees for pollination. A few flower pots on a balcony help them.' },
    serow: { name: 'Formosan Serow', note: 'Goats and cows are relatives. Both belong to the cattle family and never shed their horns. This is the only wild member of that family in Taiwan, and it can walk on steep rock.' },
  },
};
/** Sentences with values in them. */
const SAY = {
  zh: {
    cleared: (pct: string) => `已清理 ${pct}%`, locked: (pct: number) => `前面還封著，先把這一區清到 ${pct}%`, upgraded: (name: string, n: number) => `${name}升到 ${n} 級`,
    found: (item: string, money: string) => `挖到${item}，送進博物館，獎金 ${money}`, opened: (zone: string) => `${zone}開放了`, buy: (name: string, cost: string) => `升級${name}，${cost} 元`, isMax: (name: string) => `${name}已滿級`, caught: (n: number, total: number, money: string) => `接到 ${n} / ${total} 袋，賺了 ${money}`,
    combo: (n: number) => `連接 ${n}`, washed: (volume: string, money: string) => `溪水沖走 ${volume} m³ 垃圾，水獺撈去賣了 ${money}`, shiny: (money: string) => `猴子撿到亮晶晶的東西 +${money}`, honeyPaid: (money: string) => `蜂蜜 +${money}`,
    ending: (min: number, volume: string, finds: number) => `花了 ${min} 分鐘，清掉 ${volume} 立方公尺的垃圾，<br>還挖到 ${finds} 件寶物。`,
  },
  en: {
    cleared: (pct: string) => `${pct}% cleaned`, locked: (pct: number) => `Still closed. Clean this area to ${pct}% first`, upgraded: (name: string, n: number) => `${name} is now level ${n}`,
    found: (item: string, money: string) => `Found ${item}. The museum pays ${money}`, opened: (zone: string) => `${zone} is open`, buy: (name: string, cost: string) => `Upgrade ${name} for ${cost}`, isMax: (name: string) => `${name} is at max level`, caught: (n: number, total: number, money: string) => `Got ${n} of ${total} bags, worth ${money}`,
    combo: (n: number) => `${n} in a row`, washed: (volume: string, money: string) => `The water took ${volume} m³. The otter sold it for ${money}`, shiny: (money: string) => `The monkey found something shiny +${money}`, honeyPaid: (money: string) => `Honey +${money}`,
    ending: (min: number, volume: string, finds: number) => `You cleared ${volume} m³ of garbage in ${min} min<br>and dug up ${finds} ${finds === 1 ? 'treasure' : 'treasures'}.`,
  },
} as const;
export const DICTIONARIES = { zh, en };

/** The saved choice wins, unless ?lang= asks for one, then the browser. Anything that is not Chinese gets English. */
function detect(): Lang {
  if (typeof window === 'undefined') return 'zh';
  const asked = new URLSearchParams(location.search).get('lang');
  if (asked === 'zh' || asked === 'en') return asked;
  try { const saved = localStorage.getItem(KEY); if (saved === 'zh' || saved === 'en') return saved; } catch { /* storage blocked */ }
  return navigator.language?.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}
let lang: Lang = detect();
const listeners = new Set<() => void>();
export const getLang = () => lang;
export function setLang(next: Lang) {
  if (next === lang) return;
  lang = next;
  try { localStorage.setItem(KEY, next); } catch { /* keep for this visit */ }
  listeners.forEach((f) => f());
}
export function onLang(f: () => void) { listeners.add(f); }

export const t = (key: Key) => DICTIONARIES[lang][key];
export const zoneText = (id: number, l: Lang = lang) => ({ name: ZONES[l][id][0], subtitle: ZONES[l][id][1] });
export const upgradeText = (id: UpgradeId, l: Lang = lang) => UPGRADES[l][id];
export const effectText = (id: UpgradeId, level: number, l: Lang = lang) => EFFECTS[l][id](level);
export const findText = (kind: TreasureKind, l: Lang = lang) => FINDS[l][kind].name;
export const factText = (kind: TreasureKind, l: Lang = lang) => FACTS[l][kind];
export const noteText = (who: Wild, l: Lang = lang) => NOTES[l][who];
export const storyText = (kind: TreasureKind, l: Lang = lang) => FINDS[l][kind].story;
export const say = (l: Lang = lang) => SAY[l];
