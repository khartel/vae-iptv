// Tailwind v4's output leans on modern CSS (cascade layers, oklch() colors)
// that the target LG TV's Chrome 53 webview can't parse at all — an
// unsupported @layer block gets discarded wholesale, taking every utility
// rule inside it down with it, not just color-related ones. These two
// plugins run after Tailwind to down-level that output for old browsers:
// cascade-layers flattens @layer into equivalent plain (unlayered) rules,
// and oklab-function converts oklch()/oklab() colors to rgb() fallbacks.
// Both are no-ops in terms of visual result on modern browsers.
export default {
  plugins: {
    '@tailwindcss/postcss': {},
    '@csstools/postcss-cascade-layers': {},
    '@csstools/postcss-oklab-function': { preserve: false },
  },
}
