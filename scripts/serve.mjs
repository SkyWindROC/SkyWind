import {createServer} from 'node:http';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve, extname, sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {buildMain, buildTemplate} from './build.mjs';

const mime = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png', '.ico':'image/x-icon',
  '.xml':'application/xml', '.txt':'text/plain; charset=utf-8', '.woff2':'font/woff2',
};
const templateBase = '/skywind-tool-template/';

export async function serve(port = 0) {
  const output = await mkdtemp(join(tmpdir(), 'skywind-preview-'));
  const template = join(output, templateBase);
  const server = createServer(async (request, response) => {
    try {
      const {pathname} = new URL(request.url, 'http://localhost');
      if (pathname === templateBase.slice(0, -1)) {
        response.writeHead(308, {Location:templateBase}).end();
        return;
      }
      const file = resolve(output, '.' + decodeURIComponent(pathname) + (pathname.endsWith('/') ? 'index.html' : ''));
      if (!file.startsWith(output + sep)) {
        response.writeHead(403).end();
        return;
      }
      let contents;
      try { contents = await readFile(file); } catch {
        contents = await readFile(resolve(output,'404.html'));
        response.writeHead(404, {'Content-Type':mime['.html']}).end(contents);
        return;
      }
      response.writeHead(200, {'Content-Type':mime[extname(file)] ?? 'application/octet-stream'}).end(contents);
    } catch {
      response.writeHead(400).end();
    }
  });

  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', resolve);
    });
    const origin = 'http://127.0.0.1:' + server.address().port;
    await buildMain(output, origin + '/');
    await buildTemplate(template, origin + templateBase, origin + '/');
    return {origin, close: async () => {
      await new Promise((done) => server.close(done));
      await rm(output, {recursive:true, force:true});
    }};
  } catch (error) {
    server.close();
    await rm(output, {recursive:true, force:true});
    throw error;
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const preview = await serve(Number(process.argv[2] || 4173));
  console.log(preview.origin + '/');
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal, async () => {
    await preview.close();
    process.exit(0);
  });
}
