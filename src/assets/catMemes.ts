import catIconUrl from './cats/icon.jpg';
import catSmugUrl from './cats/smug.jpg';
import catHypeUrl from './cats/hype.jpg';
import catSweatUrl from './cats/sweat.jpg';
import catCryUrl from './cats/cry.jpg';

export type CatMood = 'smug' | 'hype' | 'sweat' | 'cry';

export const CAT_ASSETS = {
  icon: catIconUrl,
  smug: catSmugUrl,
  hype: catHypeUrl,
  sweat: catSweatUrl,
  cry: catCryUrl,
} as const;

export const CAT_QUIPS: Record<CatMood, string[]> = {
  smug: [
    'Drag a block onto the board. Easy dubs.',
    'Let him cook... clean moves only.',
    'Tap me anytime for a smart move hint!',
    'Fill any full row or column to blast it!',
    'Smooth like butter. Keep stacking!',
  ],
  hype: [
    'WHOA!! 200 IQ COMBO!!',
    'BRO IS ACTUALLY COOKING RIGHT NOW!',
    'SO SATISFYING!! Do that again!',
    'Absolute puzzle legend behavior.',
    'Prism energy OVERLOAD!!',
  ],
  sweat: [
    'Uhh... board is getting spicy! Try Rotate or Blast!',
    'Careful now... tight squeeze ahead!',
    'No panic! Tap me for a move hint or Swap Tray!',
    'Deep breath... you got this!',
  ],
  cry: [
    'No moves left... I am fine (pls revive me)',
    'So close!! Clear the center for a comeback?',
    'That was a great run! One more?',
  ],
};

export function pickCatQuip(mood: CatMood): string {
  const list = CAT_QUIPS[mood];
  return list[Math.floor(Math.random() * list.length)];
}
