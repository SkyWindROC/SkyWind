import {cp, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const ROOT = new URL('../', import.meta.url);
const escape = (text) => text.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');

function metadata(url, image) {
  const canonical = escape(url.href);
  return [
    '<link rel="canonical" href="' + canonical + '">',
    '<meta property="og:url" content="' + canonical + '">',
    ...(image ? ['<meta property="og:image" content="' + escape(new URL(image, url).href) + '">',
      '<meta property="og:image:alt" content="SkyWind\'s Toolbox 品牌標誌">'] : []),
    '<meta name="twitter:card" content="' + (image ? 'summary_large_image' : 'summary') + '">',
  ].join('\n  ');
}

export async function buildMain(destination, site, date = '') {
  const url = new URL(site);
  const source = new URL('site/', ROOT);
  await mkdir(destination, {recursive: true});
  await cp(source, destination, {recursive: true});
  const output = (path) => resolve(destination, path);
  const page = await readFile(new URL('index.html', source), 'utf8');
  await writeFile(output('index.html'), page.replace('<!-- SITE_METADATA -->', metadata(url, './assets/share.png')));
  const missing = await readFile(new URL('404.html', source), 'utf8');
  await writeFile(output('404.html'), missing.replaceAll('__SITE_BASE__', url.pathname));
  const canonical = escape(url.href);
  await writeFile(output('sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' + canonical + '</loc></url></urlset>\n');
  await writeFile(output('robots.txt'), 'User-agent: *\nAllow: /\nSitemap: ' + new URL('sitemap.xml', url).href + '\n');
  if (date) {
    const updates = JSON.parse(await readFile(output('data/updates.json'), 'utf8'));
    if (!updates[0].at) updates[0].at = date;
    await writeFile(output('data/updates.json'), JSON.stringify(updates, null, 2) + '\n');
  }
}

export async function buildTemplate(destination, site, mainSite) {
  const url = new URL(site);
  const main = new URL(mainSite);
  const source = new URL('tool-template/', ROOT);
  await mkdir(destination, {recursive: true});
  for (const name of ['assets','styles','tool.js','.nojekyll']) await cp(new URL(name, source), resolve(destination,name), {recursive: true});
  const page = await readFile(new URL('index.html', source), 'utf8');
  await writeFile(resolve(destination,'index.html'), page.replaceAll('__MAIN_SITE__',escape(main.href))
    .replace('<!-- SITE_METADATA -->',metadata(url)));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [kind, output, canonical, main] = process.argv.slice(2);
  if (!output || !canonical || !['main','template'].includes(kind)) {
    throw new Error('Usage: node scripts/build.mjs <main|template> <output> <canonical-url> [main-site-url]');
  }
  if (kind === 'main') await buildMain(output, canonical, process.env.SWT_RELEASE_DATE);
  else await buildTemplate(output, canonical, main);
}
