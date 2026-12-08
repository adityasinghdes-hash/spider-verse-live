// SPIDER-SOCIETY ROSTER — 100 suits & universes (data driven, easy to edit!)
// Row: [name, earth, main, alt, accent, emblem, mask, emblemStyle, aura, flags, arms?, legs?, torso?]
//  main  = mask / default arms      alt = legs / secondary      accent = glow + rim + particles
//  mask  = head style: classic | miles | s2099 | india | gwen(hood) | punk(mohawk)
//  aura  = doodles cyber gold watercolor punk pixel fire ice ink glitch cosmic sense
//  flags = comma list: cape wings mohawk bangles armsLines redeye blueeye webLight

const ROWS = [
  ['Miles Morales', 'Earth-1610', '#14141c', '#14141c', '#ff2a4b', '#ff2a4b', 'miles', 'spray', 'doodles', 'armsLines'],
  ['Gwen Stacy · Ghost-Spider', 'Earth-65', '#f2f4ff', '#14141c', '#ff2ea6', '#f2f4ff', 'gwen', 'gwen', 'watercolor', '', '', '', '#14141c'],
  ['Peter B. Parker', 'Earth-616B', '#d91627', '#2557c9', '#00e5ff', '#101018', 'classic', 'classic', 'sense', ''],
  ["Miguel O'Hara · 2099", 'Earth-928', '#0c1538', '#0c1538', '#ff1738', '#ff1738', 's2099', '2099', 'cyber', 'cape,redeye,armsLines'],
  ['Pavitr Prabhakar', 'Earth-50101', '#c8142b', '#1d4fbf', '#ffd000', '#ffd000', 'india', 'india', 'gold', 'bangles'],
  ['Hobie Brown · Spider-Punk', 'Earth-138', '#16161f', '#1f4fa8', '#ffe600', '#ff0099', 'punk', 'punk', 'punk', 'mohawk', '#b3122a'],
  ['Jessica Drew · Spider-Woman', 'Earth-42', '#b3122a', '#101018', '#ffb000', '#ffb000', 'gwen', 'bug', 'fire', '', '', '', '#101018'],
  ['Peni Parker · SP//dr', 'Earth-14512', '#ff3b5c', '#1b2a6b', '#00e5ff', '#ffffff', 'classic', 'bug', 'cyber', 'blueeye,armsLines'],
  ['Spider-Ham', 'Earth-8311', '#d91627', '#2557c9', '#ffb3d0', '#101018', 'classic', 'classic', 'doodles', ''],
  ['Spider-Man Noir', 'Earth-90214', '#1b1b1f', '#1b1b1f', '#cfcfd6', '#cfcfd6', 'classic', 'none', 'ink', ''],
  ['Spider-Byte · Margo Kess', 'Earth-22191', '#1a1030', '#d4189b', '#00f0ff', '#00f0ff', 'gwen', 'bug', 'glitch', 'blueeye,armsLines'],
  ['LEGO Spider-Man', 'Brick-Verse', '#e5191c', '#1d62d6', '#ffd800', '#101018', 'classic', 'classic', 'pixel', ''],
  ['Spider-Man 1994', 'Animated Series', '#d41626', '#1d3fa8', '#ffffff', '#101018', 'classic', 'classic', 'doodles', ''],
  ['Spider-Cat', 'Spider-Society', '#ff9b2f', '#7a3b00', '#ffe08a', '#101018', 'classic', 'classic', 'doodles', ''],
  ['Spider-Monkey', 'Spider-Society', '#8a5a2b', '#4a2f12', '#ffd27a', '#101018', 'classic', 'classic', 'ink', ''],
  ['Spider-Rex', 'Spider-Society', '#2fa64a', '#17642c', '#d8ff5c', '#101018', 'classic', 'bold', 'fire', ''],
  ['Spider-Man 1967', 'Retro Cartoon', '#d9141f', '#1c4fb8', '#ffd800', '#101018', 'classic', 'classic', 'doodles', ''],
  ['Ben Reilly · Scarlet Spider', 'Earth-94', '#c4162a', '#c4162a', '#3aa0ff', '#101018', 'classic', 'bold', 'fire', '', '', '', '#2e8fe0'],
  ['Spider-Man 2211', 'Spider-Society', '#e9eef7', '#1b2a6b', '#00d4ff', '#00d4ff', 's2099', '2099', 'ice', 'blueeye'],
  ['Ultimate Spider-Man', 'Ultimate Universe', '#d41626', '#1d3fa8', '#ffffff', '#101018', 'classic', 'classic', 'sense', ''],
  ['Spider-Man Unlimited', 'Counter-Earth', '#c8142b', '#1d4fbf', '#ffd000', '#101018', 'classic', 'classic', 'cosmic', ''],
  ['May Parker · Spider-Girl', 'Earth-982', '#c8142b', '#1d4fbf', '#ff6a9f', '#101018', 'gwen', 'classic', 'watercolor', ''],
  ['Cindy Moon · Silk', 'Earth-616', '#14141c', '#14141c', '#e83030', '#ff3b3b', 'classic', 'bug', 'ink', 'armsLines'],
  ['Anya Corazon · Araña', 'Earth-616', '#c8142b', '#111118', '#ffd000', '#ffd000', 'classic', 'bug', 'gold', ''],
  ['Kaine · Tarantula', 'Earth-616', '#bfbfc8', '#7a1020', '#ff2a2a', '#101018', 'classic', 'bug', 'ink', 'redeye'],
  ['Spider-Man Mangaverse', 'Earth-2301', '#d9141f', '#1c4fb8', '#ffffff', '#101018', 'classic', 'classic', 'ink', ''],
  ['Takuya Yamashiro · Spider-Man Japan', 'Earth-51778', '#d41626', '#e8e8f0', '#ffd800', '#ffd800', 'classic', 'bold', 'fire', ''],
  ['Billy Braddock · Spider-UK', 'Earth-833', '#1d2a6b', '#c8142b', '#ffffff', '#ffffff', 'classic', 'bold', 'punk', ''],
  ['Spider-Zero', 'Spider-Society', '#e9eef7', '#14141c', '#ff2ea6', '#ff2ea6', 'gwen', 'bug', 'glitch', ''],
  ['Symbiote Spider-Man', 'Earth-616', '#0b0b10', '#0b0b10', '#e8e8f0', '#ffffff', 'classic', 'bold', 'ink', ''],
  ['Iron Spider', 'Earth-616', '#b3122a', '#b3122a', '#ffd24a', '#ffd24a', 'classic', 'bold', 'cyber', 'armsLines'],
  ['Superior Spider-Man', 'Earth-616', '#c8142b', '#101018', '#9aa0b0', '#101018', 'classic', 'bold', 'ink', '', '', '', '#1d2a6b'],
  ['Stealth Spider-Man', 'Earth-616', '#14141c', '#14141c', '#ffffff', '#ffffff', 'classic', 'bold', 'ice', ''],
  ['Spider-Armor MK IV', 'Marvel Games', '#c8142b', '#f1f1f6', '#ffd24a', '#ffd24a', 'classic', 'bold', 'cyber', 'armsLines'],
  ['White 2099 Suit', 'Marvel Games', '#f2f4f7', '#f2f4f7', '#ff1738', '#ff1738', 's2099', '2099', 'ice', 'redeye'],
  ['Advanced Suit', 'Marvel Games', '#d41626', '#d41626', '#ffffff', '#ffffff', 'classic', 'bold', 'sense', ''],
  ['Anti-Ock Suit', 'Marvel Games', '#1f1f28', '#c8142b', '#ff7a00', '#ff7a00', 'classic', 'bold', 'fire', '', '#1f1f28', '#c8142b'],
  ['Velocity Suit', 'Marvel Games', '#1b1b24', '#1b1b24', '#ffd800', '#ffd800', 'classic', 'bold', 'cyber', 'armsLines'],
  ['Negative Suit', 'Marvel Games', '#0b0b10', '#0b0b10', '#ffffff', '#ffffff', 'classic', 'bold', 'ice', ''],
  ['Crimson Cowl Suit', 'Marvel Games', '#8a0f1f', '#8a0f1f', '#ff3b3b', '#ff3b3b', 'classic', 'bold', 'fire', ''],
  ['Bombastic Bag-Man', 'Marvel Games', '#c8142b', '#1d4fbf', '#ffd000', '#ffd000', 'classic', 'classic', 'doodles', ''],
  ['Fear Itself Suit', 'Marvel Games', '#1b1b24', '#7a1020', '#ff6a00', '#ff6a00', 'classic', 'bold', 'fire', ''],
  ['Spirit Spider', 'Marvel Games', '#d8e6ff', '#8aa9ff', '#9ad0ff', '#6a8dff', 'classic', 'bold', 'ice', 'blueeye'],
  ['Spider-Punk (Rebel)', 'Marvel Games', '#16161f', '#1f4fa8', '#ff6a3d', '#ff6a3d', 'punk', 'punk', 'punk', 'mohawk', '#b3122a'],
  ['Dark Suit', 'Marvel Games', '#1b1b1f', '#1b1b1f', '#8a8a99', '#8a8a99', 'classic', 'bold', 'ink', ''],
  ['Classic Suit', 'Marvel Games', '#d41626', '#1d4fbf', '#ffffff', '#101018', 'classic', 'classic', 'sense', ''],
  ['Webbed Suit', 'Marvel Games', '#c8142b', '#1d4fbf', '#ffffff', '#ffffff', 'classic', 'classic', 'sense', 'webLight'],
  ['Amazing Suit', 'Film Verse', '#c1121f', '#1c3b8f', '#ffd23f', '#101018', 'classic', 'classic', 'sense', ''],
  ['Raimi Suit', 'Film Verse', '#c8142b', '#1d4fbf', '#ffffff', '#101018', 'classic', 'classic', 'sense', ''],
  ['Raimi Black Suit', 'Film Verse', '#0b0b10', '#0b0b10', '#9aa0b0', '#9aa0b0', 'classic', 'classic', 'ink', ''],
  ['Homecoming Suit', 'Film Verse', '#c8142b', '#1d4fbf', '#ffd23f', '#101018', 'classic', 'classic', 'sense', ''],
  ['Upgraded Suit', 'Film Verse', '#c8142b', '#14233f', '#ffd23f', '#ffd23f', 'classic', 'bold', 'cyber', ''],
  ['Integrated Suit', 'Film Verse', '#8a0f1f', '#14233f', '#ffd23f', '#ffd23f', 'classic', 'bold', 'gold', ''],
  ['Black & Gold Suit', 'Film Verse', '#0b0b10', '#0b0b10', '#ffd23f', '#ffd23f', 'classic', 'bold', 'gold', ''],
  ['Stark Suit', 'Film Verse', '#c8142b', '#1d4fbf', '#ffd23f', '#ffd23f', 'classic', 'classic', 'cyber', ''],
  ['Night Monkey Stealth', 'Film Verse', '#101018', '#101018', '#ff3b3b', '#ff3b3b', 'classic', 'bold', 'ice', 'redeye'],
  ['Cosmic Spider-Man', 'Marvel Comics', '#2a1a6b', '#5b2bd6', '#ffffff', '#ffd23f', 'classic', 'bold', 'cosmic', ''],
  ['Spider-Man Hybrid', 'Marvel Comics', '#d41626', '#14233f', '#00e5ff', '#00e5ff', 'classic', 'bold', 'glitch', ''],
  ['Cobalt Halftone Spider', 'Ref Remix', '#1b3bd6', '#14247a', '#27d3ff', '#27d3ff', 'classic', 'bold', 'ice', 'blueeye,armsLines'],
  ['Crimson Reaper', 'Ref Remix', '#14141c', '#c8142b', '#ff2a2a', '#101018', 'classic', 'bold', 'fire', 'redeye', '#c8142b'],
  ['Crimson Wing Spider', 'Ref Remix', '#0b0b10', '#0b0b10', '#ff2a2a', '#ffffff', 'classic', 'bold', 'ink', 'wings'],
  ['Neon Rain 2099', 'Ref Remix', '#14081f', '#14081f', '#ff2a5a', '#ff2a5a', 's2099', '2099', 'cyber', 'cape,armsLines'],
  ['Gold Web 2099', 'Ref Remix', '#1a0a2e', '#1a0a2e', '#ffb000', '#ffb000', 's2099', '2099', 'gold', 'cape'],
  ['Violet Glitch Spider', 'Ref Remix', '#2b0b5e', '#2b0b5e', '#c05cff', '#c05cff', 'miles', 'spray', 'glitch', ''],
  ['Teal Ghost Spider', 'Ref Remix', '#e9fbff', '#0c2330', '#00e5c8', '#e9fbff', 'gwen', 'gwen', 'ice', '', '', '', '#0c2330'],
  ['Rose Gwen Remix', 'Ref Remix', '#ffe3f1', '#2a0b1f', '#ff4fb0', '#ffe3f1', 'gwen', 'gwen', 'watercolor', '', '', '', '#2a0b1f'],
  ['Midnight Hood Spider', 'Ref Remix', '#101018', '#101018', '#e8e8f0', '#ffffff', 'gwen', 'bug', 'ink', ''],
  ['Solar Spider', 'Ref Remix', '#ff7a00', '#8a0f1f', '#ffe08a', '#ffe08a', 'classic', 'bold', 'fire', ''],
  ['Emerald Web', 'Ref Remix', '#0f8a4a', '#0b2b1b', '#7dffb0', '#7dffb0', 'classic', 'bold', 'pixel', ''],
  ['Ultraviolet Punk', 'Ref Remix', '#1b1030', '#2b1b6b', '#b84dff', '#ff4dd0', 'punk', 'punk', 'punk', 'mohawk'],
  ['Chrome Spider', 'Ref Remix', '#c9ced8', '#7a8294', '#ffffff', '#2a2f3a', 'classic', 'bold', 'ice', 'webLight'],
  ['Amber Noir', 'Ref Remix', '#2a1a0f', '#2a1a0f', '#ffb000', '#ffb000', 'classic', 'none', 'ink', ''],
  ['Candy Verse', 'Ref Remix', '#ff7ac8', '#6ad7ff', '#fff36a', '#ffffff', 'classic', 'classic', 'doodles', ''],
  ['Ocean Spider', 'Ref Remix', '#0b6bd6', '#052b5e', '#6af0ff', '#6af0ff', 'classic', 'bold', 'ice', 'blueeye'],
  ['Inferno Spider', 'Ref Remix', '#b3122a', '#1b0b0b', '#ff9a00', '#ffd000', 'classic', 'bold', 'fire', 'redeye'],
  ['Frost Spider', 'Ref Remix', '#e9f6ff', '#9ac8ff', '#7ad7ff', '#7ad7ff', 'classic', 'bold', 'ice', 'blueeye'],
  ['Graffiti Miles', 'Ref Remix', '#14141c', '#14141c', '#ffe600', '#ff2a4b', 'miles', 'spray', 'doodles', ''],
  ['Ink Miles', 'Ref Remix', '#0b0b10', '#0b0b10', '#ffffff', '#ff2a4b', 'miles', 'spray', 'ink', ''],
  ['Prowler-Verse Spider', 'Ref Remix', '#2b1450', '#2b1450', '#ff7a00', '#ff7a00', 'miles', 'bold', 'fire', ''],
  ['Mumbattan Royal', 'Ref Remix', '#7a0f3a', '#1d3fa8', '#ffd000', '#ffd000', 'india', 'india', 'gold', 'bangles'],
  ['Mumbattan Neon', 'Ref Remix', '#ff2a6a', '#1b2a8a', '#00f0ff', '#ffe600', 'india', 'india', 'glitch', 'bangles'],
  ['Brooklyn Night', 'Ref Remix', '#10131f', '#10131f', '#7aa7ff', '#7aa7ff', 'miles', 'spray', 'pixel', ''],
  ['Pixel Spider', 'Ref Remix', '#d41626', '#1d4fbf', '#00f0ff', '#ffe600', 'classic', 'classic', 'pixel', ''],
  ['Halftone Hero', 'Ref Remix', '#d41626', '#14233f', '#ffe600', '#101018', 'classic', 'classic', 'doodles', ''],
  ['Comic Cover Spider', 'Ref Remix', '#e11d2e', '#1e40af', '#fde047', '#101018', 'classic', 'classic', 'sense', ''],
  ['Venom Rift Spider', 'Ref Remix', '#0b0b10', '#2a0b4e', '#7dff3a', '#7dff3a', 'classic', 'bold', 'glitch', ''],
  ['Gold Rush Spider', 'Ref Remix', '#ffd23f', '#7a4a00', '#ffffff', '#7a4a00', 'classic', 'bold', 'gold', 'webLight'],
  ['Silver Surfer Spider', 'Ref Remix', '#dfe5ee', '#98a2b3', '#00e5ff', '#00e5ff', 'classic', 'bold', 'cosmic', ''],
  ['Nebula Spider', 'Ref Remix', '#14073a', '#3b0f7a', '#ff7ad9', '#ffffff', 'classic', 'bold', 'cosmic', ''],
  ['Crimson 2099 Hunter', 'Ref Remix', '#2a0510', '#2a0510', '#ff1738', '#ff1738', 's2099', '2099', 'cyber', 'cape,redeye'],
  ['Ghost Web Gwen', 'Ref Remix', '#cfe9ff', '#0b1b2e', '#9ad0ff', '#cfe9ff', 'gwen', 'gwen', 'ice', '', '', '', '#0b1b2e'],
  ['Beat Drop Spider', 'Ref Remix', '#14141c', '#1f4fa8', '#ff2ea6', '#ff2ea6', 'punk', 'punk', 'glitch', 'mohawk'],
  ['Web Samurai', 'Ref Remix', '#8a0f1f', '#14141c', '#ffd23f', '#ffd23f', 'classic', 'bold', 'ink', ''],
  ['Cyber Peni', 'Ref Remix', '#ff3b5c', '#14233f', '#00f0ff', '#00f0ff', 'classic', 'bug', 'cyber', 'blueeye,armsLines'],
  ['Zebra Spider', 'Ref Remix', '#f2f2f2', '#14141c', '#ffffff', '#14141c', 'classic', 'bold', 'ink', 'webLight'],
  ['Aurora Spider', 'Ref Remix', '#0f3b4a', '#1b0f4a', '#7dffd0', '#c58bff', 'classic', 'bold', 'cosmic', ''],
  ['Paper Spider', 'Ref Remix', '#f6f1e4', '#d41626', '#14141c', '#d41626', 'classic', 'classic', 'doodles', ''],
  ['Volt Spider', 'Ref Remix', '#14141c', '#14141c', '#f6ff00', '#f6ff00', 'classic', 'bold', 'cyber', 'armsLines'],
  ['Peter Parker · Amazing Fantasy', 'Earth-616', '#d41626', '#1d4fbf', '#ffffff', '#101018', 'classic', 'classic', 'sense', 'webLight'],
  ['Multiverse Prime', 'Prime', '#d41626', '#1d4fbf', '#ffffff', '#ffd23f', 'classic', 'classic', 'glitch', ''],
];

// ---- tiny colour helpers -------------------------------------------------
function hex2rgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgb2hex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}
function mix(a, b, t) {
  const A = hex2rgb(a);
  const B = hex2rgb(b);
  return rgb2hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}
const lighten = (c, t) => mix(c, '#ffffff', t);
const darken = (c, t) => mix(c, '#000000', t);
function lum(h) {
  const [r, g, b] = hex2rgb(h);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}
function rgba(h, a) {
  const [r, g, b] = hex2rgb(h);
  return `rgba(${r},${g},${b},${a})`;
}

function build(row, i) {
  const [name, earth, main, alt, accent, emblem, mask, emb, aura, extra = '', arms = '', legs = '', torso = ''] = row;
  const flags = new Set(extra.split(',').filter(Boolean));
  const L = lum(main);
  const webColor = flags.has('webLight')
    ? lighten(main, 0.55)
    : L < 0.13
    ? mix(main, accent, 0.65)
    : darken(main, L > 0.6 ? 0.7 : 0.72);
  const eyeRim = L < 0.15 ? accent : '#0b0a10';
  const eyeInner = flags.has('redeye') ? '#ff3b55' : flags.has('blueeye') ? '#8fe9ff' : '#ffffff';
  const armsC = arms || main;
  const legsC = legs || alt;
  const torsoC = torso || main;
  return {
    id: `c${i}`,
    name: name.toUpperCase(),
    earth: earth.toUpperCase(),
    flags,
    // zones for the full-body suit painter
    torso: torsoC,
    armsColor: armsC,
    legsColor: legsC,
    boots: darken(legsC, 0.35),
    emblem,
    // mask renderer fields (kept compatible with masks.js)
    maskBase: main,
    maskHighlight: lighten(main, 0.28),
    maskShadow: darken(main, 0.55),
    webColor,
    webRGBA: rgba(webColor, 0.6),
    eyeRim,
    eyeInner,
    eyeGlow: rgba(accent, 0.7),
    accent,
    secondary: lighten(alt === main ? '#00c8ff' : alt, 0.35),
    rimColor: accent,
    portalOuter: accent,
    portalInner: lighten(emblem, 0.1),
    portalCore: mix('#2a0850', accent, 0.28),
    emblemStyle: emb,
    auraStyle: aura,
    callouts: [],
    maskStyle: mask,
  };
}

export const UNIVERSES = ROWS.map(build);

export function getUniverseByIndex(index) {
  return UNIVERSES[((index % UNIVERSES.length) + UNIVERSES.length) % UNIVERSES.length];
}
