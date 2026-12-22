'use strict';
// node vendor/bundle.js → vendor/three.r170.bundle.js (минифицированный IIFE, закоммичен; esbuild нужен только для пересборки)
const path = require('path');
require('esbuild').buildSync({
  entryPoints: [path.join(__dirname, 'three-entry.js')], bundle: true, minify: true, format: 'iife', globalName: 'THREE', target: 'es2020',
  alias: { three: path.join(__dirname, 'three', 'three.module.min.js'), 'three/addons': path.join(__dirname, 'three', 'addons') },
  outfile: path.join(__dirname, 'three.r170.bundle.js'), legalComments: 'none', banner: { js: '/* three r170 (MIT) + postprocessing */' },
});
