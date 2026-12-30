// Startpläne für neue Märkte. Es sind typische Aufteilungen, keine echten Grundrisse.
const S = (x, y, w, h, ...cats) => ({ x, y, w, h, cats });

const T = (a, ...rest) => ({ ...S(...rest), a });

export const TEMPLATES = [
  {
    id: 'discounter', name: 'Discounter', hint: 'Drei Regalblöcke, Kühlung an den Wänden',
    w: 24, h: 30, entry: { x: 20, y: 29 }, exit: { x: 4, y: 29 },
    shelves: [
      S(22, 14, 2, 12, 'gemuese', 'obst'), S(22, 3, 2, 9, 'brot'),
      S(3, 0, 18, 2, 'kaese', 'wurst', 'fleisch', 'fisch'),
      S(0, 3, 2, 9, 'milch', 'eier'), S(0, 13, 2, 4, 'kuehl'), S(0, 18, 2, 8, 'tk'),
      S(18, 4, 2, 9, 'kaffee', 'muesli'), S(18, 15, 2, 9, 'backen', 'gewuerze'),
      S(16, 4, 2, 9, 'pasta', 'konserven'), S(16, 15, 2, 9, 'saucen'),
      S(12, 4, 2, 9, 'suess', 'snacks'), S(12, 15, 2, 9, 'aktion'),
      S(10, 4, 2, 9, 'baby', 'tier'), S(10, 15, 2, 9, 'drogerie', 'haushalt'),
      S(6, 4, 2, 9, 'alkohol'), S(6, 15, 2, 9, 'alkohol'),
      S(4, 4, 2, 9, 'saft'), S(4, 15, 2, 9, 'wasser'),
    ],
  },
  {
    id: 'supermarkt', name: 'Großer Supermarkt', hint: 'Frischebereich vorn, Theken hinten, vier Regalblöcke',
    w: 30, h: 36, entry: { x: 26, y: 35 }, exit: { x: 5, y: 35 },
    shelves: [
      S(28, 20, 2, 12, 'gemuese'), S(23, 27, 3, 5, 'obst'), S(28, 5, 2, 13, 'brot'),
      S(4, 0, 22, 2, 'kaese', 'wurst', 'fleisch', 'fisch'),
      S(0, 4, 2, 11, 'milch', 'eier'), S(0, 16, 2, 6, 'kuehl'), S(0, 23, 2, 9, 'tk'),
      S(24, 5, 2, 9, 'kaffee', 'muesli'), S(24, 16, 2, 9, 'backen', 'gewuerze'),
      S(22, 5, 2, 9, 'pasta'), S(22, 16, 2, 9, 'saucen', 'konserven'),
      S(18, 5, 2, 9, 'konserven'), S(18, 16, 2, 14, 'aktion'),
      S(16, 5, 2, 9, 'suess'), S(16, 16, 2, 14, 'snacks'),
      S(12, 5, 2, 9, 'baby', 'tier'), S(12, 16, 2, 14, 'drogerie'),
      S(10, 5, 2, 9, 'haushalt'), S(10, 16, 2, 14, 'haushalt'),
      S(6, 5, 2, 9, 'alkohol'), S(6, 16, 2, 14, 'alkohol'),
      S(4, 5, 2, 9, 'saft'), S(4, 16, 2, 14, 'wasser'),
    ],
  },
  {
    id: 'drogerie', name: 'Drogeriemarkt', hint: 'Schräge Regalreihen, lange Wandregale',
    w: 26, h: 32, entry: { x: 21, y: 31 }, exit: { x: 5, y: 31 },
    shelves: [
      S(0, 3, 2, 22, 'drogerie'), S(24, 3, 2, 22, 'drogerie', 'baby'), S(3, 0, 20, 2, 'drogerie', 'haushalt'),
      T(45, 3, 7, 9, 2, 'haushalt'), T(45, 3, 13, 9, 2, 'haushalt', 'tier'), T(45, 3, 19, 9, 2, 'aktion'),
      T(-45, 14, 7, 9, 2, 'baby'), T(-45, 14, 13, 9, 2, 'muesli', 'kaffee', 'pasta'), T(-45, 14, 19, 9, 2, 'suess', 'snacks', 'saft'),
    ],
  },
  {
    id: 'getraenke', name: 'Getränkemarkt', hint: 'Kästen an den Wänden, drei Regalreihen',
    w: 22, h: 26, entry: { x: 18, y: 25 }, exit: { x: 4, y: 25 },
    shelves: [
      S(20, 3, 2, 18, 'wasser'), S(3, 0, 16, 2, 'saft', 'wasser'), S(0, 3, 2, 18, 'alkohol'),
      S(15, 5, 2, 14, 'wasser'), S(10, 5, 2, 14, 'saft', 'alkohol'), S(5, 5, 2, 14, 'alkohol', 'snacks', 'suess'), S(9, 21, 4, 2, 'aktion'),
    ],
  },
  { id: 'leer', name: 'Leerer Raum', hint: 'Alles selbst einzeichnen', w: 24, h: 30, entry: { x: 20, y: 29 }, exit: { x: 4, y: 29 }, shelves: [] },
];

// Reihenfolgen: nur die Reihenfolge der Abteilungen, kein Plan
// Jede nennt alle Abteilungen, auch die unüblichen am Schluss, damit nichts ohne Platz bleibt.
const chain = (id, name, hint, cats) => ({ id, name, hint, kind: 'kette', shelves: cats.split(' ').map((cat, i) => ({ id: `t${i}`, cats: [cat] })) });
/** Typische Reihenfolgen, direkt beim Einkauf wählbar */
export const DEFAULTS = [
  chain('typisch', 'Supermarkt', 'Obst und Gemüse zuerst, Tiefkühl zuletzt', 'obst gemuese brot kaffee muesli backen gewuerze pasta konserven saucen fleisch wurst fisch kaese milch eier kuehl suess snacks baby tier drogerie haushalt aktion alkohol saft wasser tk'),
  chain('kette-discounter', 'Discounter', 'Brot und Obst zuerst, Aktionsware in der Mitte', 'brot obst gemuese kaffee muesli backen gewuerze pasta konserven saucen fleisch wurst fisch kaese milch eier kuehl aktion baby tier drogerie haushalt suess snacks saft wasser alkohol tk'),
  chain('kette-drogerie', 'Drogerie', 'Pflege zuerst, dann Baby, Lebensmittel und Haushalt', 'aktion drogerie baby muesli kaffee backen gewuerze pasta konserven saucen suess snacks saft wasser haushalt tier alkohol obst gemuese brot fleisch wurst fisch kaese milch eier kuehl tk'),
  chain('kette-getraenke', 'Getränkemarkt', 'Wasser und Säfte zuerst, dann Bier und Wein', 'wasser saft alkohol snacks suess aktion obst gemuese brot kaffee muesli backen gewuerze pasta konserven saucen baby tier drogerie haushalt fleisch wurst fisch kaese milch eier kuehl tk'),
];
export const CHAINS = [
  ...DEFAULTS,
  { id: 'selbst', name: 'Leer anfangen', hint: 'Tippe die Abteilungen in deiner Laufreihenfolge an', kind: 'kette', shelves: [] },
];

/** Fertige Regale für den groben Plan */
export const BLOCKS = [
  ['Frische', ['brot', 'gemuese', 'obst']],
  ['Haushalt', ['drogerie', 'haushalt', 'baby', 'tier', 'aktion']],
  ['Theke', ['kaese', 'wurst', 'fleisch', 'fisch']],
  ['Vorrat', ['kaffee', 'muesli', 'backen', 'gewuerze', 'pasta', 'konserven', 'saucen', 'suess', 'snacks']],
  ['Kühlung', ['milch', 'eier', 'kuehl', 'tk']],
  ['Getränke', ['alkohol', 'saft', 'wasser']],
];
const [fresh, home, counter, dry, cold, drinks] = BLOCKS.map(b => b[1]);
const rough = (id, name, hint, ...shelves) => ({ id, name, hint, kind: 'grob', w: 14, h: 16, entry: { x: 12, y: 15 }, exit: { x: 1, y: 15 }, shelves });
export const ROUGH = [
  rough('grob', 'Supermarkt', 'Sechs große Regale, alle Abteilungen sind schon verteilt',
    S(11, 9, 3, 5, ...fresh), S(11, 2, 3, 6, ...home), S(4, 0, 6, 3, ...counter), S(5, 4, 4, 9, ...dry), S(0, 3, 3, 5, ...cold), S(0, 9, 3, 5, ...drinks)),
  rough('grob-discounter', 'Discounter', 'Brot am Eingang, Aktionsware in der Mitte',
    S(11, 9, 3, 5, 'gemuese', 'obst', 'brot'), S(11, 2, 3, 6, 'pasta', 'konserven', 'saucen', 'gewuerze', 'backen', 'muesli', 'kaffee'), S(4, 0, 6, 3, ...counter),
    S(5, 4, 4, 9, 'aktion', 'baby', 'tier', 'drogerie', 'haushalt', 'suess', 'snacks'), S(0, 3, 3, 5, ...cold), S(0, 9, 3, 5, ...drinks)),
  rough('grob-drogerie', 'Drogerie', 'Pflege, Baby und Haushalt, dazu haltbare Lebensmittel',
    S(11, 9, 3, 5, 'drogerie', 'aktion'), S(11, 2, 3, 6, 'baby'), S(4, 0, 6, 3, 'drogerie'), S(5, 4, 4, 9, 'muesli', 'kaffee', 'backen', 'gewuerze', 'pasta', 'konserven', 'saucen'),
    S(0, 3, 3, 5, 'suess', 'snacks', 'saft', 'wasser'), S(0, 9, 3, 5, 'haushalt', 'tier')),
  rough('grob-getraenke', 'Getränkemarkt', 'Wasser, Säfte, Bier und Wein, dazu Knabbereien',
    S(11, 2, 3, 12, 'wasser'), S(4, 0, 6, 3, 'saft'), S(5, 4, 4, 9, 'alkohol'), S(0, 3, 3, 5, 'alkohol'), S(0, 9, 3, 5, 'snacks', 'suess', 'aktion')),
  rough('grob-leer', 'Leerer Raum', 'Setze nur die Regale hinein, die du brauchst'),
];

export const mirror = store => ({
  ...store,
  entry: { ...store.entry, x: store.w - 1 - store.entry.x },
  exit: { ...store.exit, x: store.w - 1 - store.exit.x },
  shelves: store.shelves.map(s => ({ ...s, ...(s.a ? { a: -s.a } : {}), x: store.w - s.x - s.w, cats: s.w >= s.h ? [...s.cats].reverse() : s.cats })),
});
