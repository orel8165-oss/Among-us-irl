// Tasks, roles, settings and colors. Shared by the site and by the game server, so it must not touch the browser.

/** len: s short, m medium, l long. num: the number printed under the QR code, for a phone whose camera cannot scan. Never reuse an id or a num: they are on printed pages. */
export const TASKS = {
  card: { len: 's', num: 101, icon: '🧥', he: 'סגירת הרוכסן', en: 'Zip the coat' },
  wires: { len: 's', num: 102, icon: '🧦', he: 'זיווג גרביים', en: 'Pair the socks' },
  steer: { len: 's', num: 103, icon: '🫧', he: 'איזון השולחן', en: 'Level the table' },
  shields: { len: 's', num: 104, icon: '🟩', he: 'תיקון הפסיפס', en: 'Fix the mosaic' },
  manifolds: { len: 's', num: 105, icon: '🎈', he: 'פיצוץ בלונים', en: 'Pop the balloons' },
  filter: { len: 's', num: 106, icon: '🍂', he: 'ניקוי הגינה', en: 'Rake the garden' },
  course: { len: 's', num: 107, icon: '🐝', he: 'הדבורה והפרחים', en: 'Bee and flowers' },
  calib: { len: 's', num: 108, icon: '⏱️', he: 'עצירת השעון', en: 'Stop the clock' },
  power: { len: 's', num: 109, icon: '🪟', he: 'פתיחת הווילון', en: 'Open the blinds' },
  code: { len: 's', num: 110, icon: '🔐', he: 'הקוד של הכספת', en: 'Safe code' },
  asteroids: { len: 'm', num: 201, icon: '🦟', he: 'תפיסת יתושים', en: 'Swat mosquitoes' },
  engine: { len: 'm', num: 202, icon: '🖼️', he: 'יישור תמונות', en: 'Straighten the pictures' },
  garbage: { len: 'm', num: 203, icon: '♻️', he: 'ריקון המחזור', en: 'Empty the recycling' },
  download: { len: 'm', num: 204, icon: '🖨️', he: 'הדפסת מסמך', en: 'Print a page' },
  fuel: { len: 'm', num: 205, icon: '🚰', he: 'מילוי בקבוקים', en: 'Fill the bottles' },
  drink: { len: 'm', num: 206, icon: '🍿', he: 'מכונת החטיפים', en: 'Snack machine' },
  artifact: { len: 'm', num: 207, icon: '🪁', he: 'הרכבת העפיפון', en: 'Build the kite' },
  telescope: { len: 'm', num: 208, icon: '🔭', he: 'חיפוש בשמיים', en: 'Search the sky' },
  scan: { len: 'l', num: 301, icon: '🔋', he: 'טעינת הרובוט', en: 'Charge the robot' },
  sample: { len: 'l', num: 302, icon: '🍪', he: 'אפיית עוגיות', en: 'Bake cookies' },
  simon: { len: 'l', num: 303, icon: '🥁', he: 'לתופף בקצב', en: 'Repeat the drums' },
  sort: { len: 'l', num: 304, icon: '🗃️', he: 'סידור האוסף', en: 'Sort the collection' },
  temp: { len: 'l', num: 305, icon: '🌡️', he: 'כיוון המזגן', en: 'Set the thermostat' },
  maze: { len: 'l', num: 306, icon: '🐭', he: 'מבוך לעכבר', en: 'Mouse maze' },
  plants: { len: 'l', num: 307, icon: '🪴', he: 'השקיית צמחים', en: 'Water the plants' },
  burger: { len: 'l', num: 308, icon: '🥪', he: 'הכנת כריך', en: 'Make a sandwich' },
};
/** Stations that are not tasks. They are printed and placed like the tasks. */
export const SPECIAL = {
  emergency: { num: 901, icon: '🔔', he: 'פעמון החירום', en: 'Emergency bell' },
  lights: { num: 902, icon: '💡', he: 'תיקון החשמל', en: 'Fix the power', sab: true },
  comms: { num: 903, icon: '📺', he: 'תיקון האנטנה', en: 'Fix the antenna', sab: true },
  reactor1: { num: 904, icon: '♨️', he: 'הדוד, ברז 1', en: 'Boiler, valve 1', sab: true },
  reactor2: { num: 905, icon: '♨️', he: 'הדוד, ברז 2', en: 'Boiler, valve 2', sab: true },
};
export const STATIONS = { ...TASKS, ...SPECIAL };
export const LENS = ['s', 'm', 'l'];
export const byLen = (len) => Object.keys(TASKS).filter((id) => TASKS[id].len === len);

export const ROLES = {
  crew: { team: 'crew', color: '#8ef0c4' }, scientist: { team: 'crew', color: '#8ef0c4' }, noisemaker: { team: 'crew', color: '#8ef0c4' },
  impostor: { team: 'impostor', color: '#ff6b57' }, jester: { team: 'jester', color: '#ff8ad8' },
};
export const SABS = ['lights', 'comms', 'reactor'];

/** key: [default, min, max, step], a list of choices, or true/false. Times are in seconds. */
export const RULES = {
  impostors: [1, 1, 4, 1], killCd: [40, 10, 120, 5],
  short: [2, 0, 6, 1], medium: [1, 0, 5, 1], long: [1, 0, 5, 1], spread: { def: 'some', of: ['few', 'some', 'all'] }, bar: { def: 'always', of: ['always', 'meetings', 'never'] },
  meetings: [1, 0, 5, 1], emergencyCd: [30, 0, 120, 5], gather: [30, 0, 120, 5], discuss: [30, 0, 180, 15], vote: [60, 15, 300, 15], confirm: true, anonymous: false,
  scientist: [0, 0, 3, 1], noisemaker: [0, 0, 3, 1], jester: [0, 0, 1, 1],
  sabotage: true, sabCd: [45, 15, 120, 5], reactor: [75, 30, 180, 15],
  record: true, live: true,
};
export const RULE_GROUPS = { impostor: ['impostors', 'killCd', 'sabotage', 'sabCd', 'reactor'], tasks: ['short', 'medium', 'long', 'spread', 'bar'], meeting: ['meetings', 'emergencyCd', 'gather', 'discuss', 'vote', 'confirm', 'anonymous'], roles: ['scientist', 'noisemaker', 'jester'], general: ['record', 'live'] };
/** Seconds are shown for these. */
export const SECONDS = new Set(['killCd', 'sabCd', 'reactor', 'emergencyCd', 'gather', 'discuss', 'vote']);
export const defaults = () => Object.fromEntries(Object.entries(RULES).map(([k, r]) => [k, Array.isArray(r) ? r[0] : r.of ? r.def : r]));
/** Keeps only known settings with allowed values. */
export function clean(s) {
  const out = defaults();
  for (const [k, r] of Object.entries(RULES)) {
    const v = s?.[k];
    if (Array.isArray(r)) { if (Number.isFinite(v)) out[k] = Math.min(r[2], Math.max(r[1], Math.round(v / r[3]) * r[3])); }
    else if (r.of) { if (r.of.includes(v)) out[k] = v; } else if (typeof v === 'boolean') out[k] = v;
  }
  return out;
}

export const COLORS = ['#d7263d', '#2447d8', '#138a3e', '#f06bc8', '#f58a1f', '#f7e14b', '#4a5568', '#e8eef7', '#7b3fd1', '#7a4a24', '#36e0e8', '#5cf04a', '#7d1b3a', '#ffc2dd', '#fff3b0', '#8193ab', '#a59b7b', '#ff7f73', '#1f8f8f', '#b9a4ff'];
export const MIN_PLAYERS = 3, MAX_PLAYERS = 20;
/** The most impostors that still leaves the crew a majority. */
export const maxImpostors = (n) => Math.max(1, Math.min(4, Math.floor((n - 1) / 2)));
