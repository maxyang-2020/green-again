// Folds the build into one self-contained page: dist/還山.html opens with a double click, no server needed.
import { readFileSync, writeFileSync } from 'node:fs';
let html = readFileSync('dist/index.html', 'utf8');
html = html.replace(/<link rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+)"[^>]*>/, (_, f) => `<style>${readFileSync(`dist/${f}`, 'utf8')}</style>`);
let js = '';
html = html.replace(/<script type="module"[^>]*src="\.\/(assets\/[^"]+)"[^>]*><\/script>/, (_, f) => { js = readFileSync(`dist/${f}`, 'utf8').replaceAll('</script', '<\\/script'); return ''; });
if (!js) throw new Error('bundle not found in dist/index.html');
html = html.replace('</body>', () => `<script type="module">${js}</script>\n</body>`);
if (/(src|href)="\.\//.test(html)) throw new Error('external reference left in page');
writeFileSync('dist/還山.html', html);
console.log('dist/還山.html', Math.round(html.length / 1024), 'KB');
