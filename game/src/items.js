// The six highland items. Item boxes sit in two lanes at fixed fractions of
// every lap; what a box gives depends on race position, so karts at the back
// draw the strong comebacks and the leader mostly draws defence.

export const ITEMS = {
  turbo:  { name: 'Turbo Tea',    icon: '🍵', color: '#7ed957', blurb: 'boost' },
  shield: { name: 'Bubble Shield', icon: '🫧', color: '#6ec6ff', blurb: 'blocks one hit' },
  chili:  { name: 'Chili Shot',   icon: '🌶️', color: '#ff5a4e', blurb: 'spins a rival' },
  sticky: { name: 'Sticky Rice',  icon: '🍙', color: '#f4ead2', blurb: 'trap behind you' },
  magnet: { name: 'Magnet Bell',  icon: '🔔', color: '#ffd94d', blurb: 'pulls boxes + speed' },
  star:   { name: 'Star Lantern', icon: '🏮', color: '#ffb84d', blurb: 'invincible boost' },
};

// Weighted draw by position (1 = leader … 8 = last).
const TABLES = [
  ['shield', 'shield', 'sticky', 'turbo', 'chili'],
  ['shield', 'sticky', 'turbo', 'turbo', 'chili', 'magnet'],
  ['turbo', 'chili', 'sticky', 'shield', 'magnet', 'turbo'],
  ['turbo', 'chili', 'magnet', 'turbo', 'star', 'chili'],
  ['turbo', 'star', 'chili', 'magnet', 'turbo', 'star'],
  ['star', 'turbo', 'chili', 'star', 'magnet', 'turbo'],
  ['star', 'star', 'turbo', 'chili', 'magnet', 'star'],
  ['star', 'turbo', 'star', 'chili', 'star', 'magnet'],
];

export function drawItem(position, rnd) {
  const table = TABLES[Math.min(7, Math.max(0, position - 1))];
  return table[Math.floor(rnd() * table.length) % table.length];
}

// Item-box rows: fraction of lap length, two lanes either side of centre.
export const BOX_ROWS = [0.10, 0.27, 0.44, 0.60, 0.76, 0.91];
export const BOX_LANES = [-46, 0, 46];
export const BOX_RESPAWN = 6; // seconds before a taken box returns
