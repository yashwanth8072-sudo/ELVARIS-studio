// Numbers as words, the way an English narrator says them (cardinal, ordinal, year, decimal).
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen',
  'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALE = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion', 'sextillion'];
const ORD = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };

function below1000(n) {
  const out = [];
  if (n >= 100) { out.push(ONES[Math.floor(n / 100)], 'hundred'); n %= 100; if (n) out.push('and'); }
  if (n >= 20) { out.push(TENS[Math.floor(n / 10)]); n %= 10; if (n) out.push(ONES[n]); } else if (n > 0) out.push(ONES[n]);
  return out;
}

/** 1234 → ['one','thousand','two','hundred','and','thirty','four'] ; takes a string of digits so huge numbers keep every digit */
export function cardinal(digits) {
  let s = String(digits).replace(/^0+(?=\d)/, '');
  if (s === '0') return ['zero'];
  if (s.length > SCALE.length * 3) return [...s].map((d) => ONES[+d]);
  const groups = [];
  while (s.length) { groups.unshift(+s.slice(-3)); s = s.slice(0, -3); }
  const out = [];
  groups.forEach((g, i) => {
    const scale = SCALE[groups.length - 1 - i];
    if (!g) return;
    if (!scale && out.length && g < 100) out.push('and');
    out.push(...below1000(g)); if (scale) out.push(scale);
  });
  return out;
}

export function ordinal(digits) {
  const w = cardinal(digits), last = w[w.length - 1];
  w[w.length - 1] = ORD[last] || (last.endsWith('y') ? last.slice(0, -1) + 'ieth' : last + 'th');
  return w;
}

export function year(digits) {
  const n = +digits, hi = Math.floor(n / 100), lo = n % 100;
  if (hi === 0 || (hi % 10 === 0 && lo < 10) || hi >= 100) return cardinal(digits);
  if (lo === 0) return [...cardinal(String(hi)), 'hundred'];
  if (lo < 10) return [...cardinal(String(hi)), 'oh', ONES[lo]];
  return [...cardinal(String(hi)), ...cardinal(String(lo))];
}

/** '3.5' → three point five ; '0.25' → zero point two five */
export function decimal(str) {
  const [a, b = ''] = str.split('.'), frac = b.replace(/0+$/, '') || '0';
  return [...cardinal(a || '0'), 'point', ...[...frac].map((d) => ONES[+d])];
}
