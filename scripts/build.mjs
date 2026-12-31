import { build } from 'esbuild';
await build({entryPoints:['scripts/qr-entry.js'],bundle:true,format:'esm',platform:'browser',outfile:'public/vendor/qr.js',minify:true,legalComments:'linked'});
