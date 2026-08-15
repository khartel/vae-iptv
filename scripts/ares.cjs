#!/usr/bin/env node
// Wrapper for the globally-installed @webosose/ares-cli tools.
//
// Its dependency tree (fstream/core-util-is/etc.) still calls legacy
// util.is*() helpers that Node removed in recent major versions — running
// any ares-* command directly on a modern Node (this project uses Node 24;
// ares-cli's own README recommends Node 10.24.1-14.15.1) crashes partway
// through with e.g. "TypeError: isDate is not a function". Patching them
// back onto util before loading the real bin script works around it
// without needing a second Node install just for these commands.
//
// Usage: node scripts/ares.cjs <install|launch|inspect|shell|...> [args...]
const { execSync } = require('child_process')
const path = require('path')
const util = require('util')

const patches = {
  isDate: (d) => Object.prototype.toString.call(d) === '[object Date]',
  isRegExp: (d) => Object.prototype.toString.call(d) === '[object RegExp]',
  isBoolean: (d) => typeof d === 'boolean',
  isNumber: (d) => typeof d === 'number',
  isString: (d) => typeof d === 'string',
  isObject: (d) => d !== null && typeof d === 'object',
  isFunction: (d) => typeof d === 'function',
  isNull: (d) => d === null,
  isNullOrUndefined: (d) => d === null || d === undefined,
  isUndefined: (d) => d === undefined,
  isArray: Array.isArray,
  isBuffer: Buffer.isBuffer,
  isSymbol: (d) => typeof d === 'symbol',
  isError: (e) =>
    Object.prototype.toString.call(e) === '[object Error]' ||
    e instanceof Error,
  isPrimitive: (d) =>
    d === null || (typeof d !== 'object' && typeof d !== 'function'),
}
for (const [name, fn] of Object.entries(patches)) {
  if (typeof util[name] !== 'function') util[name] = fn
}

const command = process.argv[2]
if (!command) {
  console.error(
    'Usage: node scripts/ares.cjs <install|launch|inspect|shell|...> [args...]',
  )
  process.exit(1)
}

const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim()
const target = path.join(
  globalRoot,
  '@webosose',
  'ares-cli',
  'bin',
  `ares-${command}.js`,
)

process.argv.splice(2, 1)
process.argv[1] = target
require(target)
