// Lets "node --test tests/" run every test in this folder: Node takes the
// folder as one file and loads this one. "node --test" on its own finds the
// *.test.mjs files directly.
const { readdirSync } = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

for (const name of readdirSync(__dirname).filter(n => n.endsWith('.test.mjs')).sort()) {
  import(pathToFileURL(join(__dirname, name)).href);
}
