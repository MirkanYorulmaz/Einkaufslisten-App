import { PICS } from './picture.js';

// Eigene kleine Zeichnungen je Abteilung, alle auf 24 × 24
const P = {
  obst: '<path fill="#e2402f" d="M12 7.6C9 5.6 4 7 4 12.6 4 17 7.3 21.5 9.9 21.5c1 0 1.3-.5 2.1-.5s1.1.5 2.1.5C16.7 21.5 20 17 20 12.6 20 7 15 5.6 12 7.6z"/><path fill="#7a4a24" d="M11.4 7.8c0-2.3.3-3.9 1.4-5.3l1 .7c-.8 1.1-1.1 2.6-1.1 4.6z"/><path fill="#5da33a" d="M13.2 5.6c.6-2.4 2.7-3.5 5.2-3.2-.4 2.5-2.6 3.8-5.2 3.2z"/>',
  gemuese: '<path fill="#f0822b" d="M9 8.3l6.7 6.7C12 19 7 21.5 3 21c-.5-4 2-9 6-12.7z"/><path fill="#c9611a" d="M8 12l2.5 1.2-.4.8L7.6 12.8zM6.2 16l2.3 1-.4.8-2.2-1z"/><path fill="#4d9a3c" d="M13.3 10.7C12 7 13 3.5 15 2c1.3 2 1.5 3.8 1 5.5C17.8 6.3 20 6 22 7c-1.3 2.3-3.5 3.6-6 3.7z"/>',
  brot: '<path fill="#c98238" d="M3 9.5C3 6.5 6.5 5 12 5s9 1.5 9 4.5c0 1.5-.8 2.3-1.5 2.7V18c0 .8-.6 1.3-1.4 1.3H5.9c-.8 0-1.4-.5-1.4-1.3v-5.8C3.8 11.8 3 11 3 9.5z"/><path fill="#f2cb8b" d="M5 9.6C5 8 7.5 7 12 7s7 1 7 2.6c0 .9-.7 1.3-1.3 1.5v6.2H6.3v-6.2C5.7 10.9 5 10.5 5 9.6z"/>',
  milch: '<path fill="#4c8fd6" d="M7 7l2-4h6l2 4v14H7z"/><path fill="#fff" d="M7 9h10v8H7z"/><path fill="#cfe2f7" d="M9 3h6v1.5H9z"/><path fill="#4c8fd6" d="M12 10.5c1.5 1.8 2 2.6 2 3.4a2 2 0 0 1-4 0c0-.8.5-1.6 2-3.4z"/>',
  kaese: '<path fill="#f7b92e" d="M2.5 12.5L16 5c3 .5 5.3 3 5.5 7.5z"/><path fill="#ffd566" d="M2.5 12.5h19V19h-19z"/><circle cx="8" cy="15.8" r="1.7" fill="#d9941a"/><circle cx="15.5" cy="16.5" r="1.3" fill="#d9941a"/><circle cx="16" cy="9.6" r="1.2" fill="#d9941a"/>',
  wurst: '<path fill="none" stroke="#b5392f" stroke-width="6" stroke-linecap="round" d="M5.5 9c1 6 7 10 13 7.5"/><path fill="none" stroke="#e2776a" stroke-width="1.4" stroke-linecap="round" d="M6.5 9.5c1.2 4 5 6.8 9 6.5"/><path fill="none" stroke="#7a4a24" stroke-width="1.5" stroke-linecap="round" d="M5 5.5L4.3 3.5M21.5 15.5l1-1"/>',
  fleisch: '<path fill="#c23b45" d="M4 12C3 7 7.5 3.5 12.5 4.2 18 5 21.5 8.5 21 13c-.4 3.7-3.5 4-6 4.8-3 1-5.5 2.5-8 .7C5 17.2 4.5 14.5 4 12z"/><path fill="#f3a3a0" d="M6.3 11.8C5.6 8.5 8.6 6 12.3 6.5c4 .5 6.7 3 6.4 6.2-.2 2-2.3 2.2-4.3 2.9-2.3.7-4.2 1.8-6 .7-1.3-.8-1.8-2.7-2.1-4.5z"/><circle cx="10.5" cy="10.5" r="2" fill="#fff4ee"/>',
  fisch: '<path fill="#4a9db0" d="M2 12c3-5 9-6.5 14-2l5-3.5c-.5 2-1 3.5-1 5.5s.5 3.5 1 5.5L16 14c-5 4.5-11 3-14-2z"/><path fill="#8fcbd6" d="M4 12c2.5 3.2 7 4 11 1.2-3.5.8-7.5.3-11-1.2z"/><circle cx="6.5" cy="11" r="1" fill="#123"/>',
  eier: '<path fill="#e9b98a" d="M12 2.5c3.8 0 7 5.5 7 10.5a7 7 0 0 1-14 0c0-5 3.2-10.5 7-10.5z"/><path fill="#f7dcc0" d="M10.3 5.5C8.5 7 7.3 9.8 7.2 12.5c.5-2.5 1.7-5 3.7-6.3.6-.5 0-1.2-.6-.7z"/>',
  kuehl: '<path fill="#3f8f7a" d="M3 11h18c0 5-3 9-9 9s-9-4-9-9z"/><path fill="#ecd9a5" d="M4 11c1-3 4-4.5 8-4.5s7 1.5 8 4.5z"/><path fill="#c9542f" d="M10 9.2c1-1 3-1 4 0z"/><path fill="#5da33a" d="M15 6.5c0-2 1.5-3.5 3.5-3.5 0 2-1.5 3.5-3.5 3.5z"/>',
  tk: '<path fill="none" stroke="#3f9fd8" stroke-width="2" stroke-linecap="round" d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2L3.8 16.8M9.5 4L12 6.2 14.5 4M9.5 20l2.5-2.2 2.5 2.2M4.2 10.5l3-1L6.5 6.3M19.8 13.5l-3 1 .7 3.2M19.8 10.5l-3-1 .7-3.2M4.2 13.5l3 1-.7 3.2"/>',
  pasta: '<g fill="none" stroke="#efb93c" stroke-width="2" stroke-linecap="round"><path d="M5 11.500c0-4 4-4 4-.5M8.500 11c0-6 5.500-6 5.500 0M12.500 11c0-4.500 6-4.500 6 .5"/><path stroke="#d89a1c" d="M7 11.500c1-3 3.500-3 4 0M13.500 11.500c.5-2.500 3-2.500 3 0"/></g><path fill="#4f7fb8" d="M3 11.500h18c0 4.500-3 8.500-9 8.500s-9-4-9-8.500z"/><path fill="#86abd4" d="M3 11.500h18l-.2 1.800H3.200z"/><path fill="#3a6296" d="M8 19.500h8V21.500H8z"/>',
  konserven: '<path fill="#9fb0b8" d="M5 5h14v14.5c0 1-3 2-7 2s-7-1-7-2z"/><path fill="#d8402f" d="M5 8.5h14v8.5H5z"/><ellipse cx="12" cy="5" rx="7" ry="2.2" fill="#d5dfe3"/><circle cx="12" cy="12.8" r="2.6" fill="#ffe08a"/>',
  saucen: '<path fill="#8a9a2e" d="M10 2h4v5c0 1.5 3 2.5 3 6v7c0 1-.7 1.7-1.7 1.7H8.7C7.7 21.7 7 21 7 20v-7c0-3.5 3-4.5 3-6z"/><path fill="#5b3a1e" d="M9.6 1.5h4.8v2.7H9.6z"/><path fill="#f5f0d0" d="M7 13h10v5H7z"/>',
  gewuerze: '<path fill="#d9e2e6" d="M7 9h10l1 11.5c0 .8-.5 1.2-1.2 1.2H7.2c-.7 0-1.2-.4-1.2-1.2z"/><path fill="#c9542f" d="M6.7 13h10.6l.6 7.5H6.1z"/><path fill="#6d7a82" d="M7 9c0-4 2-6 5-6s5 2 5 6z"/><g fill="#fff"><circle cx="10" cy="6.5" r=".8"/><circle cx="14" cy="6.5" r=".8"/><circle cx="12" cy="5" r=".8"/></g>',
  backen: '<path fill="#efe3cc" d="M5 6h14l1 14.5c0 .6-.5 1-1 1H5c-.5 0-1-.4-1-1z"/><path fill="#cdb78f" d="M5 3h14v3.5H5z"/><path fill="none" stroke="#c98238" stroke-width="1.5" stroke-linecap="round" d="M12 19v-8M12 13c-2 0-3-1-3-2.5M12 13c2 0 3-1 3-2.5M12 16.5c-2 0-3-1-3-2.5M12 16.5c2 0 3-1 3-2.5"/>',
  muesli: '<path fill="#e8a02c" d="M5.5 8h13v11c0 1.5-1 2.5-2.5 2.5H8c-1.5 0-2.5-1-2.5-2.5z"/><path fill="#7a4a24" d="M5 4.5C5 3.7 5.6 3 6.5 3h11c.9 0 1.5.7 1.5 1.5V8H5z"/><path fill="#fff3cf" d="M8 11.5h8v6H8z"/><path fill="#e8a02c" d="M12 12.7l1.7 1v2l-1.7 1-1.7-1v-2z"/>',
  kaffee: '<path fill="#7b4a2b" d="M4 9h13v6.5A5.5 5.5 0 0 1 11.5 21h-2A5.5 5.5 0 0 1 4 15.5z"/><path fill="none" stroke="#7b4a2b" stroke-width="2" d="M17 11h1.5a2.5 2.5 0 0 1 0 5H17"/><path fill="none" stroke="#b99a86" stroke-width="1.5" stroke-linecap="round" d="M8 6.5c-1-1.2 1-2.3 0-3.7M12.5 6.5c-1-1.2 1-2.3 0-3.7"/>',
  suess: '<path fill="#6b3a22" d="M5 3h14v18H5z"/><path fill="#8d5233" d="M6.5 4.5h5v4h-5zM12.7 4.5h5v4h-5zM6.5 9.7h5v3h-5zM12.7 9.7h5v3h-5z"/><path fill="#d8436b" d="M4 13.5l3-1.2 3 1.2 3-1.2 3 1.2 4-1.2V21.5H4z"/>',
  snacks: '<path fill="#b5752f" d="M12 2.5c3 0 4.5 2 4.2 4.5-.2 1.7-.7 2.5-.2 4 .6 1.6 2.5 2.5 2.5 5.5 0 3-2.7 5-6.5 5s-6.5-2-6.5-5c0-3 1.9-3.9 2.5-5.5.5-1.5 0-2.3-.2-4C7.5 4.5 9 2.5 12 2.5z"/><path fill="none" stroke="#e2ad6b" stroke-width="1.2" stroke-linecap="round" d="M10.5 5.5v2M13.5 5.5v2M9 14.5v3M12 14v4M15 14.5v3"/>',
  wasser: '<path fill="#5fb8e0" d="M9.5 5h5v2c0 1.5 2.5 2.5 2.5 5.5V20c0 1-.7 1.7-1.7 1.7H8.7C7.7 21.7 7 21 7 20v-7.5C7 9.5 9.5 8.5 9.5 7z"/><path fill="#2371a8" d="M9.5 2h5v3h-5z"/><path fill="#fff" d="M7 12.5h10v4.5H7z"/><path fill="none" stroke="#5fb8e0" stroke-width="1.3" d="M8 15c1.3-1.3 2.7 1.3 4 0s2.7 1.3 4 0"/>',
  saft: '<path fill="#f79a1e" d="M6 9h12l-1.2 12.5H7.2z"/><path fill="#ffc15c" d="M6 9h12l-.3 3H6.3z"/><path fill="none" stroke="#d8436b" stroke-width="1.6" stroke-linecap="round" d="M12 9l2-6.5h3"/><circle cx="7" cy="7.5" r="3.5" fill="#ffd23f"/><circle cx="7" cy="7.5" r="2.2" fill="#fff0a8"/>',
  alkohol: '<path fill="#8c1d3f" d="M7 3h10c.5 5-1 9-5 9S6.5 8 7 3z"/><path fill="#e9d9e0" d="M7 3h10l.05 1.8H6.950z"/><path fill="#b9a3ad" d="M11.2 11.5h1.6V19h-1.6z"/><path fill="#b9a3ad" d="M7.5 21.5c0-1.5 2-2.5 4.5-2.5s4.5 1 4.5 2.5z"/>',
  drogerie: '<path fill="#8f7bd0" d="M6.5 10h11v10c0 1-.6 1.7-1.6 1.7H8.1c-1 0-1.6-.7-1.6-1.7z"/><path fill="#5d4aa0" d="M10.7 5h2.6v5h-2.6zM7 3h6.3v2.3H9.5L7 6z"/><path fill="#fff" d="M8.5 13h7v5h-7z"/>',
  haushalt: '<path fill="#e4e9ec" d="M4 5h11v15H4z"/><ellipse cx="15" cy="12.5" rx="5" ry="7.5" fill="#f6f8f9"/><ellipse cx="15" cy="12.5" rx="1.8" ry="3" fill="#b88a5a"/><path fill="none" stroke="#b8c4ca" stroke-width="1.1" d="M4 10h6.5M4 15h6.5"/><ellipse cx="15" cy="12.5" rx="5" ry="7.5" fill="none" stroke="#c6d0d5" stroke-width=".8"/>',
  baby: '<path fill="#f7c9d5" d="M7.5 9h9v10.5c0 1.2-.8 2-2 2h-5c-1.2 0-2-.8-2-2z"/><path fill="#fff" d="M7.5 13h9v6.5c0 1.2-.8 2-2 2h-5c-1.2 0-2-.8-2-2z"/><path fill="#4c8fd6" d="M7 6.5h10V9.5H7z"/><path fill="#eab07c" d="M10 6.5c0-1.5.5-2 .8-3 .3-1.3 2.1-1.3 2.4 0 .3 1 .8 1.5.8 3z"/>',
  tier: '<g fill="#a0643a"><ellipse cx="6" cy="11" rx="2.2" ry="2.9"/><ellipse cx="10" cy="6.3" rx="2.2" ry="3"/><ellipse cx="14.5" cy="6.3" rx="2.2" ry="3"/><ellipse cx="18.3" cy="11" rx="2.2" ry="2.9"/><path d="M12.2 11.5c3 0 5.3 3.5 5.3 6 0 2-1.5 2.8-3 2.5-1-.2-1.5-.5-2.3-.5s-1.3.3-2.3.5c-1.5.3-3-.5-3-2.5 0-2.5 2.3-6 5.3-6z"/></g>',
  aktion: '<path fill="#e2402f" d="M12.5 3H20a1 1 0 0 1 1 1v7.5L12.2 20.3a1.5 1.5 0 0 1-2.1 0L3.7 13.9a1.5 1.5 0 0 1 0-2.1z"/><circle cx="17" cy="7" r="1.7" fill="#fff"/><path fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" d="M9 15.5l5-5"/><circle cx="9.5" cy="11.5" r="1.1" fill="#fff"/><circle cx="13.5" cy="14.5" r="1.1" fill="#fff"/>',
  eigen: '<path fill="#8a93a0" d="M4 4h16v4H4zM4 10h16v4H4zM4 16h16v4H4z"/>',
  '': '<circle cx="12" cy="12" r="9.5" fill="#a9a2ad"/><path fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" d="M9.3 9.5c0-3.5 5.4-3.4 5.4-.2 0 2.2-2.7 2.2-2.7 4.5"/><circle cx="12" cy="17" r="1.3" fill="#fff"/>',
};
const iconBody = id => (Object.hasOwn(P, id || '') && P[id]) || (id ? P.eigen : P['']);
/** Zeichen einer Abteilung als [Maß, Inhalt]. own: selbst gewähltes Bild einer eigenen Abteilung */
export const catSign = (id, own = '') => (Object.hasOwn(PICS, own) ? [32, PICS[own].svg] : [24, iconBody(id)]);
export const catIcon = (id, own) => { const [size, body] = catSign(id, own); return `<svg class="ci" viewBox="0 0 ${size} ${size}" aria-hidden="true">${body}</svg>`; };

/** Bild eines Artikels, ohne eigenes Bild das seiner Abteilung */
export const picture = (id, cat, own) => (Object.hasOwn(PICS, id || '') ? `<svg class="ci" viewBox="0 0 32 32" aria-hidden="true">${PICS[id].svg}</svg>` : catIcon(cat, own));

const U = {
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', x: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5', back: 'M15 5l-7 7 7 7',
  addlist: 'M4 6.5h16M4 12h16M4 17.5h7.5M18 14.500v6M15 17.500h6',
  paste: 'M9 4h6v3H9zM9 5.5H6V20h12V5.5h-3M9 12h6M9 15.5h4', dots: 'M12 5.5v.01M12 12v.01M12 18.5v.01', list: 'M4 7l1.5 1.5L8 6M4 16l1.5 1.5L8 15M12 7.5h8M12 16.5h8',
  book: 'M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13', shop: 'M4 10v10h16V10M3 10l2-6h14l2 6c-1 2-3.5 2-4.5 0-1 2-3.5 2-4.5 0-1 2-3.5 2-4.5 0-1 2-3.5 2-4.5 0zM10 20v-5h4v5',
  palette: 'M12 3.5c-5 0-9 3.700-9 8.500s4 8.500 9 8.500c1.500 0 2.200-1 2-2.200-.3-1.600.6-2.800 2.300-2.800H18c1.900 0 3-1.300 3-3.300 0-4.900-4-8.700-9-8.700zM7.500 12v.01M9.800 8v.01M14.500 8v.01',
  lens: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20.5 20.5M10.5 8v5M8 10.5h5',
  share: 'M12 15V4M8 7.5L12 3.5l4 4M6 11H5v9.5h14V11h-1',
  load: 'M12 4v11M8 11.5l4 4 4-4M5 15v5.5h14V15',
  mic: 'M12 3.500a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3zM5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21M8.500 21h7',
  box: 'M4 8l8-4 8 4v8.500l-8 4-8-4zM4 8l8 4 8-4M12 12v8.500M8 6l8 4',
  week: 'M4 6h16v14.500H4zM4 10.500h16M8.500 3.500v4M15.500 3.500v4M8 14.500h3M8 17.500h6',
  pot: 'M5 10.5h14v5.5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM3 10.5h18M9 7.5c0-2 1.5-1.5 1.5-4M13.5 7.5c0-2 1.5-1.5 1.5-4',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  photo: 'M4 5h16v14H4zM4 16.500l4.500-4.500 3.500 3.500 2.500-2.500 5.500 5M15.500 9v.01',
  bill: 'M5 3.500l2.300 1.500L9.700 3.500 12 5l2.300-1.500L16.700 5 19 3.500v17L16.700 19l-2.400 1.500L12 19l-2.300 1.500L7.300 19 5 20.500zM8.500 9.500h7M8.500 13.500h4.500', camera: 'M4 7.500h4L9.500 5h5L16 7.500h4V19H4zM12 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z',
  next: 'M9 5l7 7-7 7', down: 'M5 9l7 7 7-7', up: 'M5 15l7-7 7 7', grab: 'M5 8h14M5 12h14M5 16h14',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6zM9 19.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6z', redo: 'M16 5l4 4-4 4M20 9H10a5.5 5.5 0 0 0 0 11h3', shrink: 'M11 6v5H6M13 18v-5h5M11 11L5 5M13 13l6 6', undo: 'M8 5L4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-3', trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13', turn: 'M19 12a7 7 0 1 1-2-5M17.5 3v4.5H13', copy: 'M9 9h11v11H9zM15 9V4H4v11h5',
  find: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20.5 20.5', filter: 'M4 6h16M7 12h10M10 18h4',
  sort: 'M7 4v16M3.5 16.5L7 20l3.5-3.5M13 6h8M13 12h6M13 18h4', flip: 'M12 3v18M9 7L3 17h6zM15 7l6 10h-6z', grow: 'M5 10V5h5M19 14v5h-5M5 5l6 6M19 19l-6-6', edit: 'M4 20l1-4L16 5l3 3L8 19z', go: 'M5 12h13M13 6.5L18.5 12 13 17.5', pin: 'M12 21c4-5 6-8 6-11a6 6 0 0 0-12 0c0 3 2 6 6 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', size: 'M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4',
};
export const uiPath = name => U[name];
export const ui = name => `<svg class="ui" viewBox="0 0 24 24" aria-hidden="true"><path d="${U[name]}"/></svg>`;
