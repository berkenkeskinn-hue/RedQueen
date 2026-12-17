// Semt 1 — Yüzey ve Giriş. Harita, eşyalar, belgeler ve yerleşimler.
// Bir karo (tile) 2 metre. x sağa, y aşağı (dünyada z) gider.
// #  bina duvarı     R  kaya / dağ     F  çit
// .  iç zemin        ,  kar (dış)      S  güvenli oda zemini
// E  asansör zemini  D  normal kapı    K  kilitli kapı
export const TILE = 2;

export const MAP = [
  '##############################', // 0
  '#......#.....#.....#.........#', // 1  ofis | güvenlik | soyunma | asansör holü
  '#......#.....#.....#..EEEE...#', // 2
  '#......#.....#.....#..EEEE...#', // 3
  '#......#.....#.....#.........#', // 4
  '###D######K#####D########K####', // 5
  '#......#..............#......#', // 6  nöbetçi odası | lobi | jeneratör
  '#......#..............#......#', // 7
  '#......D..............D......#', // 8
  '#......#..............#......#', // 9
  '###D####..............#......#', // 10
  '#SSSSSS#..............#......#', // 11 güvenli oda
  '#SSSSSS#..............#......#', // 12
  '##############..##############', // 13 ana giriş (kırık kapı)
  'R,,,,,,,,,,,,,,,,,,,,,,,,,,,,R', // 14
  'R,,,,,,,,,,,,,,,,,,,,,,,,,,,,R', // 15
  'R,,#####,,,,,,,,,,,,,,,,,,,,,R', // 16 bekçi kulübesi
  'R,,#...#,,,,,,,,,,,,,,,,,,,,,R', // 17
  'R,,#...#,,,,,,,,,,,,,,,,,,,,,R', // 18
  'R,,##D##,,,,,,,,,,,,,,,,,,,,,R', // 19
  'R,,,,,,,,,,,,,,,,,,,,,,,,,,,,R', // 20
  'R,,,,,,,,,,,,,,,,,,,,,,,,,,,,R', // 21
  'R,,,,,,,,,,,,,,,,,,,,,,,,,,,,R', // 22
  'RFFFFFFFFFFFF,,,,FFFFFFFFFFFFR', // 23 çit ve kapı boşluğu
  'R,,,,,,,,,,,,,,,,,,,,,,,,,,,,R', // 24
  'R,,,,,,,,,,,,,,,,,,,,,,,,,,,,R', // 25
  'R,,,,,,,,,,,,,,,,,,,,,,,,,,,,R', // 26
  'R,,,,,,,,,,,,,,,,,,,,,,,,,,,,R', // 27
  'R,,,,,,,,,,,,,,,,,,,,,,,,,,,,R', // 28
  'R,,,,,,,,,,,,,,,,,,,,,,,,,,,,R', // 29
  'R,,,,,,,,,,,,,,,,,,,,,,,,,,,,R', // 30
  'R,,,,,,,,,,,,,,,,,,,,,,,,,,,,R', // 31
  'R,,,,,,,,,,,,,,,,,,,,,,,,,,,,R', // 32
  'RRRRRRRRRRRRRRRRRRRRRRRRRRRRRR'  // 33
];

export const START = { x: 14.5, y: 31 };

// Kilitli kapılar: anahtar ya da kod
export const LOCKS = {
  '10,5': { code: '4471' },          // güvenlik odası, tuş takımı
  '25,5': { key: 'redcard' }          // asansör holü
};

// Bölgeler: iç ses tetikleri ve karanlık alanlar
export const ZONES = [
  { id: 'building', x0: 0, y0: 13, x1: 29, y1: 15, line: 'building' },
  { id: 'lobby', x0: 8, y0: 6, x1: 21, y1: 12, line: 'lobby' },
  { id: 'office', x0: 1, y0: 1, x1: 6, y1: 4, line: 'office' },
  { id: 'gen', x0: 23, y0: 6, x1: 28, y1: 12, line: 'dark' },
  { id: 'safe', x0: 1, y0: 11, x1: 6, y1: 12, line: 'safe', safe: true },
  { id: 'locker', x0: 14, y0: 1, x1: 18, y1: 4, line: 'family' }
];

// Eşyalar (çantada bir kutu kaplar)
export const ITEMS = {
  bandage: { icon: '✚', color: '#d9d2c3', name: { tr: 'Sargı bezi', en: 'Bandage' }, desc: { tr: 'Az can verir, kanamayı durdurur. (+35)', en: 'Restores a little health. (+35)' } },
  firstaid: { icon: '✚', color: '#e04646', name: { tr: 'İlk yardım kiti', en: 'First aid kit' }, desc: { tr: 'Çok can verir. Nadir. (+80)', en: 'Restores a lot of health. Rare. (+80)' } },
  vaccine: { icon: '◆', color: '#6ee07a', name: { tr: 'Aşı dozu', en: 'Vaccine dose' }, desc: { tr: 'Enfeksiyonu düşürür. Çok kıymetli. (−40)', en: 'Lowers infection. Precious. (−40)' } },
  battery: { icon: '▮', color: '#e6c84a', name: { tr: 'Pil', en: 'Battery' }, desc: { tr: 'El fenerini doldurur.', en: 'Recharges the flashlight.' } },
  scrap: { icon: '⚙', color: '#9aa3a8', name: { tr: 'Hurda', en: 'Scrap' }, desc: { tr: 'Silah geliştirmek için.', en: 'Used for weapon upgrades.' } },
  watch: { icon: '◷', color: '#d6b25e', name: { tr: 'Altın saat', en: 'Gold watch' }, desc: { tr: 'Arkasına "M. için, 20 yıl" yazılmış. Satılabilir.', en: 'Engraved "For M., 20 years". Can be sold.' } }
};

export const KEYS = {
  redcard: { name: { tr: 'Kırmızı anahtar kartı', en: 'Red keycard' } },
  fuse: { name: { tr: 'Jeneratör sigortası', en: 'Generator fuse' } }
};

// Belgeler ve ses kayıtları (Nathan'ın askeri cihazında okunur)
export const DOCS = {
  letter2019: {
    kind: 'doc',
    title: { tr: 'Mektup — Çvş. D. Alvarez, 2019', en: 'Letter — Sgt. D. Alvarez, 2019' },
    body: {
      tr: 'Lena,\n\nBize "kurtarma" dediler. İçeri girmeden asansörün dışarıdan mühürlendiğini gördüm. Kimseyi kurtarmaya gelmedik.\n\nAşağıdan sesler geliyor. İnsan sesleri. Bazıları yardım istiyor, bazıları... başka bir şey.\n\nEğer bu mektubu biri bulursa: güvenlik odasına bak. Kodu ofisteki biri bir yere yazmış olmalı. Hep yazarlar.\n\nSeni seviyorum.\n— Danny',
      en: 'Lena,\n\nThey called it a "rescue". Before we went in I saw the elevator was sealed from the outside. We didn\u2019t come to rescue anyone.\n\nThere are voices from below. Human voices. Some ask for help, some... something else.\n\nIf anyone finds this: check the security office. Someone in the office must have written the code down. They always do.\n\nI love you.\n— Danny'
    }
  },
  guardlog: {
    kind: 'doc',
    title: { tr: 'Nöbet defteri — Kuzey kapısı', en: 'Gate log — North gate' },
    body: {
      tr: '03:10 — Northline kamyonu. Kasa mühürlü. "Gönüllü" 6 kişi. Kayıt açılmayacak.\n03:40 — Aşağıdan alarm. Telsizde çığlık.\n03:52 — Asansör kilitlendi. Emir yukarıdan: KİMSE ÇIKMAYACAK.\n04:15 — Kapının öbür tarafında biri hâlâ vuruyor.\n04:16 — Durmuyor.',
      en: '03:10 — Northline truck. Sealed cargo. 6 "volunteers". No record.\n03:40 — Alarm from below. Screaming on the radio.\n03:52 — Elevator locked. Order from above: NOBODY COMES OUT.\n04:15 — Someone is still banging on the other side of the door.\n04:16 — It won\u2019t stop.'
    }
  },
  memo: {
    kind: 'doc',
    title: { tr: 'Yapışkan not — Ofis masası', en: 'Sticky note — Office desk' },
    body: {
      tr: 'Güvenlik odası kodunu YİNE değiştirdiler.\n\n4 - 4 - 7 - 1\n\nUnutursam Hendricks beni öldürür.\n— M.',
      en: 'They changed the security office code AGAIN.\n\n4 - 4 - 7 - 1\n\nIf I forget it Hendricks will kill me.\n— M.'
    }
  },
  reception: {
    kind: 'doc',
    title: { tr: 'Danışma kaydı — Ziyaretçiler', en: 'Reception — Visitor log' },
    body: {
      tr: 'Ziyaretçi: "Ajan R." — CIA denetimi. Yetki: SINIRSIZ.\nRefakatçi: Dr. C. Moreau\nAmaç: Ironwood faz 3 incelemesi.\n\nNot: Ajanın çıkış kaydı yok.',
      en: 'Visitor: "Agent R." — CIA audit. Clearance: UNLIMITED.\nEscort: Dr. C. Moreau\nPurpose: Ironwood phase 3 review.\n\nNote: No exit record for the agent.'
    }
  },
  sealmail: {
    kind: 'doc',
    title: { tr: 'E-posta — Northline / CIA', en: 'Email — Northline / CIA' },
    body: {
      tr: 'KİME: Güvenlik Şefi Hendricks\nKİMDEN: Northline Pharmaceuticals — Yönetim\nKONU: Kapatma protokolü\n\nOrtağımızla anlaşıldı. Faz 3 sızıntısı durumunda asansör DIŞARIDAN mühürlenecek. Aşağıdaki personel, aileleri ve denekler tahliye edilmeyecek.\n\nVeriler ve numune önceliklidir. İnsanlar değil.\n\nBu e-postayı silin.',
      en: 'TO: Security Chief Hendricks\nFROM: Northline Pharmaceuticals — Management\nRE: Containment protocol\n\nAgreed with our partner. In case of a phase 3 breach the elevator will be sealed FROM THE OUTSIDE. Staff below, their families and subjects will not be evacuated.\n\nData and the sample come first. People do not.\n\nDelete this email.'
    }
  },
  lastlog: {
    kind: 'audio',
    title: { tr: 'Ses kaydı — Teknisyen B. Kowalski', en: 'Audio log — Technician B. Kowalski' },
    body: {
      tr: '[cızırtı] ...Kowalski, asansör holü. Elektriği kestiler. Bilerek. Sigortayı söküp soyunma odasındaki dolabıma sakladım, belki biri... belki biri yukarı çıkmak ister diye.\n\nAşağıda kızım var. Yedi yaşında. Ona döneceğim dedim.\n\n[uzaktan bir çığlık]\n\nBirileri kapıyı açarsa... lütfen önce aşağıdakileri çıkarın. [kayıt sonu]',
      en: '[static] ...Kowalski, elevator hall. They cut the power. On purpose. I pulled the fuse and hid it in my locker in the locker room, in case... in case someone wants to go up.\n\nMy daughter is down there. Seven years old. I told her I\u2019d come back.\n\n[a distant scream]\n\nIf someone opens the doors... please, get the people below out first. [end of recording]'
    }
  }
};

// Koleksiyonlar (toplam sayılar tüm oyun için)
export const COLLECTIONS = {
  tag: { name: { tr: 'Denek künyeleri', en: 'Subject tags' }, total: 40 },
  memento: { name: { tr: 'Takım hatıraları', en: 'Team mementos' }, total: 12 },
  zero: { name: { tr: 'Hasta Sıfır\u2019ın izleri', en: 'Traces of Patient Zero' }, total: 10 },
  badge: { name: { tr: 'Ironwood rozetleri', en: 'Ironwood badges' }, total: 10 }
};
export const COLL_ITEMS = {
  tag_01: { set: 'tag', name: { tr: 'Künye #0117 — "J. Doe"', en: 'Tag #0117 — "J. Doe"' }, body: { tr: 'Kayıp. Yaş: ~30. Teslim: Northline kamyonu. Durum: FAZ 2.', en: 'Missing person. Age: ~30. Delivered: Northline truck. Status: PHASE 2.' } },
  badge_01: { set: 'badge', name: { tr: 'Rozet — Ironwood Güvenlik', en: 'Badge — Ironwood Security' }, body: { tr: 'Arkasında kazınmış: "Faz 3 — İzinsiz giren vurulur."', en: 'Engraved on the back: "Phase 3 — Trespassers will be shot."' } },
  memento_01: { set: 'memento', name: { tr: 'Takım yaması — "Kurt Sürüsü"', en: 'Unit patch — "Wolfpack"' }, body: { tr: 'Nathan\u2019ın eski takımının yaması. Burada ne işi var?', en: 'The patch of Nathan\u2019s old unit. What is it doing here?' } }
};

// Aranabilir objeler. x,y karo koordinatı (ondalık olabilir).
// Liste: item / ammo / credits / doc / key / coll / weapon
export const SEARCH = [
  { id: 'corpse2019', x: 17.5, y: 26.5, kind: 'corpse', name: { tr: 'Ceset — CIA askeri', en: 'Corpse — CIA soldier' }, line: 'corpse',
    loot: [{ doc: 'letter2019' }, { ammo: 'rifle', n: 6 }, { item: 'bandage' }] },
  { id: 'truckbox', x: 21.2, y: 28.5, kind: 'crate', name: { tr: 'Kamyon kasası', en: 'Truck crate' },
    loot: [{ credits: 40 }, { item: 'battery' }] },
  { id: 'boothdesk', x: 5, y: 17.4, kind: 'desk', name: { tr: 'Kulübe masası', en: 'Booth desk' },
    loot: [{ doc: 'guardlog' }, { ammo: 'rifle', n: 4 }, { coll: 'memento_01' }] },
  { id: 'reception', x: 12, y: 7.3, kind: 'desk', name: { tr: 'Danışma masası', en: 'Reception desk' },
    loot: [{ doc: 'reception' }, { credits: 15 }] },
  { id: 'officedesk', x: 3, y: 1.6, kind: 'desk', name: { tr: 'Ofis masası', en: 'Office desk' },
    loot: [{ doc: 'memo' }, { item: 'scrap' }] },
  { id: 'officecab', x: 6.3, y: 4.3, kind: 'cabinet', name: { tr: 'Dosya dolabı', en: 'File cabinet' },
    loot: [{ credits: 25 }, { item: 'watch' }] },
  { id: 'guardlocker', x: 1.6, y: 6.6, kind: 'cabinet', name: { tr: 'Nöbetçi dolabı', en: 'Guard locker' },
    loot: [{ ammo: 'rifle', n: 8 }, { item: 'bandage' }] },
  { id: 'secdesk', x: 10.5, y: 1.6, kind: 'desk', name: { tr: 'Güvenlik masası', en: 'Security desk' },
    loot: [{ key: 'redcard' }, { doc: 'sealmail' }] },
  { id: 'secrack', x: 12.4, y: 3.5, kind: 'cabinet', name: { tr: 'Silah rafı', en: 'Weapon rack' },
    loot: [{ weapon: 'shotgun' }, { ammo: 'shotgun', n: 6 }, { coll: 'badge_01' }] },
  { id: 'locker1', x: 14.6, y: 1.3, kind: 'cabinet', name: { tr: 'Dolap — Kowalski', en: 'Locker — Kowalski' },
    loot: [{ key: 'fuse' }, { item: 'battery' }] },
  { id: 'locker2', x: 16.6, y: 1.3, kind: 'cabinet', name: { tr: 'Dolap — Reyes', en: 'Locker — Reyes' },
    loot: [{ item: 'firstaid' }, { credits: 30 }] },
  { id: 'toolbox', x: 24, y: 11.5, kind: 'crate', name: { tr: 'Alet kutusu', en: 'Toolbox' },
    loot: [{ coll: 'tag_01' }, { ammo: 'rifle', n: 8 }, { item: 'scrap' }] },
  { id: 'recorder', x: 21, y: 4, kind: 'recorder', name: { tr: 'Kayıt cihazı', en: 'Voice recorder' },
    loot: [{ doc: 'lastlog' }] }
];

// Diğer etkileşimler
export const INTERACT = [
  { id: 'terminal', x: 1.6, y: 11.4, type: 'terminal' },
  { id: 'depot', x: 6.3, y: 11.4, type: 'depot' },
  { id: 'bed', x: 3.5, y: 12.5, type: 'bed' },
  { id: 'generator', x: 26, y: 7.2, type: 'generator' },
  { id: 'elevator', x: 24, y: 3, type: 'elevator' }
];

// Engeller (dünya birimiyle değil karo cinsinden: x,y merkez, w,h boyut)
export const PROPS = [
  { x: 21.2, y: 27, w: 1.4, h: 3, type: 'truck' },
  { x: 8, y: 29, w: 2.6, h: 1.4, type: 'car' },
  { x: 12, y: 7, w: 3, h: 0.7, type: 'desk' },
  { x: 3, y: 1.4, w: 2, h: 0.7, type: 'desk' },
  { x: 10.5, y: 1.4, w: 2, h: 0.7, type: 'desk' },
  { x: 5, y: 17.3, w: 1.6, h: 0.6, type: 'desk' },
  { x: 26, y: 7, w: 3, h: 1.2, type: 'generator' },
  { x: 3.5, y: 12.4, w: 2, h: 0.8, type: 'bed' },
  { x: 17, y: 9, w: 1, h: 1, type: 'crate' },
  { x: 9.5, y: 11.5, w: 1, h: 1, type: 'crate' },
  { x: 19.5, y: 6.8, w: 1.2, h: 0.8, type: 'crate' },
  { x: 25, y: 20, w: 1, h: 1, type: 'barrel' },
  { x: 4, y: 25, w: 1, h: 1, type: 'barrel' }
];

// Enfekteler: kıyafet semte göre (guard, tech, sci, office, cia)
export const INFECTED = [
  { id: 'i1', x: 15, y: 9.5, look: 'guard', idle: 'mutter' },
  { id: 'i2', x: 3.5, y: 8.5, look: 'guard', idle: 'huddle' },
  { id: 'i3', x: 4, y: 3, look: 'office', idle: 'wander' },
  { id: 'i4', x: 17, y: 3, look: 'tech', idle: 'mutter' },
  { id: 'i5', x: 25, y: 10.5, look: 'tech', idle: 'huddle' },
  { id: 'i6', x: 27.5, y: 9, look: 'sci', idle: 'wander' },
  { id: 'i7', x: 27, y: 2, look: 'cia', idle: 'wander' }
];
