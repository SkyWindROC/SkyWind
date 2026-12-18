const {readFileSync, writeFileSync} = require('node:fs');
const {resolve} = require('node:path');
const sharp = require(process.env.SWT_SHARP || 'sharp');

const assets = resolve(__dirname, '../site/assets');
const read = (name) => readFileSync(resolve(assets, name), 'utf8').trim();
const write = (name, value) => writeFileSync(resolve(assets, name), value);
const group = (source) => source.slice(source.indexOf('>') + 1, source.lastIndexOf('</svg>'));
const mark = read('mark.svg');
const signature = read('signature.svg');
const toolbox = '<path d="M0 2h22M11 2v21m17-12c0-5 3-8 9-8s9 3 9 8v4c0 5-3 8-9 8s-9-3-9-8zm25 0c0-5 3-8 9-8s9 3 9 8v4c0 5-3 8-9 8s-9-3-9-8zM79 2v21h16m7-21v21h12c8 0 8-11 0-11h-12m0-10h11c8 0 8 10 0 10m16-1c0-5 3-8 9-8s9 3 9 8v4c0 5-3 8-9 8s-9-3-9-8zm24-9 20 21m0-21-20 21" fill="none" stroke="#eef2ff" stroke-width="3.1" stroke-linecap="square" stroke-linejoin="round"/>';
const lockup = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 142">' +
  '<title>SkyWind\'s Toolbox</title><rect x="1" y="1" width="478" height="140" rx="22" fill="#10172a" stroke="#818cf8"/>' +
  '<g transform="translate(24 30) scale(.85)">' + group(mark) + '</g>' +
  '<g transform="translate(131 6)">' + group(signature) + '</g>' +
  '<g transform="translate(139 104) scale(.95)">' + toolbox + '</g></svg>';

async function exportBrand() {
  write('logo.svg', lockup);
  const raster = (source) => sharp(Buffer.from(source), {density: 144});
  const png = (source, name, width) => raster(source).resize({width}).png({compressionLevel:9}).toFile(resolve(assets,name));
  await png(mark,'mark.png',512);
  await png(signature,'signature.png',644);
  await png(lockup,'logo.png',960);

  const sizes = [16,32,48];
  const icons = await Promise.all(sizes.map((size) => raster(mark).resize(size,size).png().toBuffer()));
  const header = Buffer.alloc(6 + sizes.length * 16);
  header.writeUInt16LE(1,2);
  header.writeUInt16LE(sizes.length,4);
  let offset = header.length;
  for (const [index, entry] of icons.entries()) {
    const start = 6 + index * 16;
    header[start] = sizes[index];
    header[start + 1] = sizes[index];
    header.writeUInt16LE(1,start + 4);
    header.writeUInt16LE(32,start + 6);
    header.writeUInt32LE(entry.length,start + 8);
    header.writeUInt32LE(offset,start + 12);
    offset += entry.length;
  }
  write('favicon.ico',Buffer.concat([header,...icons]));

  const card = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">' +
    '<defs><radialGradient id="bg"><stop stop-color="#322760"/><stop offset="1" stop-color="#080b16"/></radialGradient></defs>' +
    '<rect width="1200" height="630" fill="url(#bg)"/><ellipse cx="600" cy="315" rx="545" ry="183" transform="rotate(-14 600 315)" fill="none" stroke="#818cf8" stroke-opacity=".44"/>' +
    '<ellipse cx="600" cy="315" rx="502" ry="215" transform="rotate(11 600 315)" fill="none" stroke="#818cf8" stroke-opacity=".32"/>' +
    '<g transform="translate(168 187) scale(1.8)">' + group(lockup) + '</g></svg>';
  await png(card,'share.png',1200);
}

exportBrand().catch((error) => { console.error(error); process.exitCode = 1; });
