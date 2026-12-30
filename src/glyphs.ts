/* SKYHENGE GUARDIANS / glyphs.ts
   The small drawings of the ships and their skins, for the menu and for the card that says what a win came to. */
import { CHASSIS_CONFIGS } from './config';
import type { ChassisId, Skin } from './types';

/** What a win comes to, for the card that is up for a few seconds after it. */
export interface Win {
  readonly score: number;
  readonly gains: { readonly glyph: Element; readonly text: string }[];
}

/** The drawing of a ship, or of its skin. */
export const glyphOf = (ship: ChassisId, skin: Skin = 'craft') => {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
    p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  g.setAttribute('viewBox', '0 0 48 40');
  g.setAttribute('aria-hidden', 'true');
  g.setAttribute('class', 'glyph');
  p.setAttribute('d', CHASSIS_CONFIGS[ship].glyph[skin]);
  p.setAttribute('fill-rule', 'evenodd');
  g.append(p);
  return g;
};
