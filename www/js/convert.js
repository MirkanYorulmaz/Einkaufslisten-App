// Einen Markt genauer machen: Reihenfolge → Grob → Genau. Artikelplätze ziehen mit um.

/**
 * Aus der Reihenfolge werden wenige große Regale an den Wänden: rechts hinauf, oben entlang, links herunter.
 * Auf dieser Runde ist der kürzeste Weg genau die bisherige Reihenfolge, solange niemand Regale verschiebt.
 * seg: altes Fach → neues Fach
 */
export function toRough(store, uid) {
  const n = store.shelves.length; const count = Math.min(6, Math.ceil(n / 5)); const seg = new Map();
  const [right, top] = [[0, 0], [0, 1], [1, 0], [1, 1], [1, 2], [2, 1], [2, 2]][count];
  const blocks = Array.from({ length: count }, (_, i) => {
    const links = store.shelves.slice(Math.round(n * i / count), Math.round(n * (i + 1) / count)); const id = uid('s'); const cats = [...new Set(links.map(s => s.cats[0]))];
    for (const s of links) seg.set(`${s.id}/${s.cats[0]}`, `${id}/${s.cats[0]}`);
    return { id, cats, back: [...cats].reverse(), long: Math.max(4, cats.length) };
  });
  const [R, T, L] = [blocks.slice(0, right), blocks.slice(right, right + top), blocks.slice(right + top)]; const need = side => side.reduce((sum, b) => sum + b.long + 1, 0);
  const w = Math.max(12, need(T) + 7); const h = Math.max(12, Math.max(need(R), need(L)) + 5); const shelves = [];
  let y = h - 1; for (const b of R) { y -= b.long + 1; shelves.push({ id: b.id, x: w - 3, y, w: 3, h: b.long, cats: b.back }); }
  let x = w - 3; for (const b of T) { x -= b.long + 1; shelves.push({ id: b.id, x, y: 0, w: b.long, h: 3, cats: b.back }); }
  y = 4; for (const b of L) { shelves.push({ id: b.id, x: 0, y, w: 3, h: b.long, cats: b.cats }); y += b.long + 1; }
  const places = Object.fromEntries(Object.entries(store.places).filter(([, at]) => seg.has(at)).map(([key, at]) => [key, seg.get(at)]));
  return { store: { id: store.id, name: store.name, kind: 'grob', sample: false, w, h, entry: { x: w - 2, y: h - 1 }, exit: { x: 1, y: h - 1 }, shelves, places }, seg };
}

/** Aus dem groben wird ein genauer Plan: gleiche Regale auf einem feineren Raster. Türen an der Wand bleiben an der Wand. */
export function toFine({ kind, ...store }) {
  const k = Math.max(store.w, store.h) <= 30 ? 2 : 1;
  const door = p => ({ x: p.x === store.w - 1 ? store.w * k - 1 : p.x * k, y: p.y === store.h - 1 ? store.h * k - 1 : p.y * k });
  return { store: { ...store, w: store.w * k, h: store.h * k, entry: door(store.entry), exit: door(store.exit), shelves: store.shelves.map(s => ({ ...s, x: s.x * k, y: s.y * k, w: s.w * k, h: s.h * k })) }, seg: new Map() };
}
