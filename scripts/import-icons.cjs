const {writeFileSync, readFileSync} = require('node:fs');
const {resolve} = require('node:path');
const modulePath = process.env.SWT_LUCIDE || 'lucide';
const lucide = require(modulePath);

const names = {
  'arrow-right':'ArrowRight', 'arrow-up':'ArrowUp', 'arrow-down':'ArrowDown',
  home:'House', grid:'Grid2X2', list:'List', star:'Star', pin:'Pin', settings:'Settings',
  search:'Search', menu:'Menu', more:'Ellipsis', x:'X', sun:'Sun', moon:'Moon', history:'History',
  activity:'Activity', layers:'Layers', ruler:'Ruler', gamepad:'Gamepad2', repeat:'Repeat2',
  bike:'Bike', grip:'GripVertical', info:'Info',
};
const entries = Object.entries(names).map(([key, name]) => {
  const value = lucide[name];
  if (!Array.isArray(value)) throw Error('Missing Lucide icon: ' + name);
  return [key,value.map(([tag,attrs]) => '<' + tag + Object.entries(attrs)
    .map(([attribute, command]) => ' ' + attribute + '="' + command + '"').join('') + '/>').join('')];
});

const source = `// Lucide SVG geometry. See THIRD-PARTY.md.
const paths = ${JSON.stringify(Object.fromEntries(entries),null,2)};

export function icon(name) {
  return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    (Object.hasOwn(paths, name) ? paths[name] : paths.grid) + '</svg>';
}
`;
writeFileSync(resolve(__dirname,'../site/scripts/icons.js'),source);
writeFileSync(resolve(__dirname,'../site/THIRD-PARTY.md'),
  '# Lucide icons\n\n' + readFileSync(resolve(modulePath,'LICENSE'),'utf8'));
