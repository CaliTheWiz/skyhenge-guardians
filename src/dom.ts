/* SKYHENGE GUARDIANS / dom.ts */
/** Finds an element the page must have. A missing one is a broken page, so say which. */
export function getEl<T extends HTMLElement = HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Missing element #${id}`);
  return e as T;
}
/** Same, for drawings: SVG elements aren't HTMLElements. */
export function getSvg(id: string): SVGElement {
  const e = document.getElementById(id) as Element | null;
  if (!(e instanceof SVGElement)) throw new Error(`Missing drawing #${id}`);
  return e;
}
