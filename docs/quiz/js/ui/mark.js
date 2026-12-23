/* hand-drawn red-pen ○ and ✕ */
const PATHS = {
  right: ['M33 7c-14 0-26 10-26 25 0 14 11 25 25 25 15 0 25-11 25-25C57 18 46 8 31 9'],
  wrong: ['M12 12c13 12 27 26 40 41', 'M52 10C39 24 26 38 11 53']
};
const SVG = 'http://www.w3.org/2000/svg';

export function markSvg(grade) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of PATHS[grade]) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}
