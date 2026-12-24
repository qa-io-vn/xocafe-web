// The stylesheet is written in the pixels of the design (src/css/main.css). The build turns every length of 4 px and more
// into rem, so the whole page grows with the root size: on a very wide screen (main.css sets it there) and when a visitor
// asks the browser for larger letters. Media queries stay in px; hairlines under 4 px stay in px, so they keep crisp.
export function pxToRem(css) {
  return css
    .split(/(@media[^{]*\{)/)
    .map((part, i) => (i % 2 ? part : part.replace(/(?<![\w.#-])(-?)(\d*\.?\d+)px\b/g, (all, sign, n) => (Number(n) < 4 ? all : `${sign}${Number((Number(n) / 16).toFixed(5))}rem`))))
    .join('');
}

/** Comments and blank lines are for the people who edit the source, not for a phone. */
export const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '\n').replace(/^\n+/, '');
