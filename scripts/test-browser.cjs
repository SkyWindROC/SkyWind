const {test} = require('node:test');
const assert = require('node:assert/strict');
const {existsSync,mkdirSync} = require('node:fs');
const {join} = require('node:path');
const {chromium} = require(process.env.SWT_PLAYWRIGHT || 'playwright');

const browserPath = process.env.SWT_BROWSER || ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
const output = process.env.SWT_TEST_OUTPUT;
const storageKey = 'skywind.toolbox.preferences.v1';

test('SkyWind’s Toolbox acceptance', async (t) => {
  const {serve} = await import('./serve.mjs');
  const site = await serve();
  t.after(() => site.close());
  const browser = await chromium.launch({executablePath:browserPath,headless:true});
  t.after(() => browser.close());
  const context = await browser.newContext({viewport:{width:1440,height:960},
    reducedMotion:'reduce',permissions:['clipboard-read','clipboard-write']});
  const p = await context.newPage();
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on('pageerror', (error) => errors.push(error.message));
  const go = (hash, page = p) => page.goto(site.origin + '/#' + hash);
  const text = (value, page = p) => page.getByText(value,{exact:true});
  const button = (name, page = p) => page.getByRole('button',{name,exact:true});
  const prefs = () => p.evaluate((key) => JSON.parse(localStorage.getItem(key))?.preferences,storageKey);
  const order = (page = p) => page.locator('#catalog [data-open]').evaluateAll((items) => items.map((item) => item.dataset.open));
  const card = (id, page = p) => page.locator('#catalog [data-id="' + id + '"]');
  const template = site.origin + '/skywind-tool-template/';
  const fixtures = [
    {id:'alpha', name:'甲 工程計算', category:'工程', icon:'ruler', keywords:['公厘','換算']},
    {id:'beta', name:'乙 遊戲搜尋', category:'遊戲', icon:'gamepad', keywords:['指令']},
    {id:'gamma', name:'丙 跑步計算', category:'運動', icon:'activity', keywords:['配速']},
  ].map((entry,i) => ({...entry,summary:'驗收用工具摘要',status:'published',url:template + '?tool=' + entry.id,
    publishedAt:'2026-12-1' + (i+1),updatedAt:'2026-12-1' + (i+4),version:'1.0.0'}));
  const mockIndex = (page) => page.route('**/data/tools.json', route => route.fulfill({json:[...fixtures,
    {id:'future',name:'開發驗收項目',summary:'狀態測試',category:'生活',status:'testing',keywords:[]}]}));

  await t.test('production index, layouts, navigation, glass, 404 and independent template', async () => {
    await go('home');
    await text('目前有 5 項工具列於開發計畫。').waitFor();
    await p.getByRole('heading',{name:'最新上架',exact:true}).waitFor();
    assert.equal(await p.locator('#frequent [data-open]').getAttribute('href'),'https://skywindroc.github.io/pokemon-go-tools/');
    if (output) {
      mkdirSync(output,{recursive:true});
      await p.screenshot({path:join(output,'home-desktop.png')});
      await p.setViewportSize({width:390,height:844});
      await p.screenshot({path:join(output,'home-mobile.png')});
      await p.setViewportSize({width:1440,height:960});
      await button('切換至晨曦天光').click();
      await p.screenshot({path:join(output,'home-daybreak.png')});
      await button('切換至深邃星空').click();
    }
    const glass = await p.locator('.empty:visible').first().evaluate((node) => {
      const s = getComputedStyle(node);
      return [s.borderRadius,s.backdropFilter,s.backgroundColor,s.borderColor];
    });
    assert.deepEqual(glass,['16px','blur(16px)','rgba(17, 24, 44, 0.55)','rgba(129, 140, 248, 0.8)']);
    await p.locator('#home-query').fill('工程');
    await button('搜尋').click();
    await text('找不到符合條件的工具。').waitFor();
    assert.equal(await p.locator('#tool-query').inputValue(),'工程');
    assert.equal(await button('遊戲').isVisible(),true);
    for (const route of ['changelog','settings','about','favorites','roadmap']) {
      await go(route);
      await p.locator('#view-' + route).waitFor();
    }
    assert.equal(await p.locator('#roadmap [data-id]').count(),5);
    assert.equal(await p.locator('#roadmap [data-id="pokemon-go-search"]').count(),0);
    assert.equal(await p.locator('#roadmap a').count(),0);
    for (const [width,columns] of [[1600,4],[1440,4],[1439,3],[1024,3],[1023,2],[600,2],[599,2],[360,2],[359,1],[320,1]]) {
      await p.setViewportSize({width,height:820});
      const metrics = await p.locator('#roadmap').evaluate((node) => [
        getComputedStyle(node).gridTemplateColumns.split(' ').length,document.documentElement.scrollWidth,
        document.querySelector('main').getBoundingClientRect().width,
      ]);
      assert.equal(metrics[0],columns,'columns at ' + width);
      assert.equal(metrics[1],width,'overflow at ' + width);
      assert.ok(metrics[2] <= 1440);
    }
    await p.setViewportSize({width:1440,height:960});
    await go('unknown');
    await p.locator('#view-missing').waitFor();
    assert.equal((await p.goto(site.origin+'/missing/deep/path')).status(),404);
    await p.getByRole('link',{name:'返回工具箱',exact:true}).click();
    await p.waitForURL(site.origin + '/');
    await p.goto(template);
    await p.getByRole('heading',{name:'共用工具模板'}).waitFor();
    assert.equal(await p.locator('.back-link').getAttribute('href'),site.origin + '/');
    await p.locator('#theme').click();
    assert.ok(await p.evaluate(() => localStorage.getItem('skywind.tool.template.theme.v1')));
    assert.equal((await p.request.get(site.origin+'/assets/share.png')).ok(),true);
    assert.ok((await (await p.request.get(site.origin+'/sitemap.xml')).text()).includes(site.origin + '/'));
  });

  await mockIndex(p);
  await t.test('published tools, search, actions, both desktop reorder methods and opening history', async () => {
    await go('tools');
    await text('3 項工具').waitFor();
    await button('遊戲').click();
    assert.deepEqual(await order(),['beta']);
    assert.equal(await button('生活').count(),0);
    await button('全部').click();
    await p.locator('#tool-query').fill('公厘　工程');
    assert.deepEqual(await order(),['alpha']);
    await p.locator('#tool-query').fill('');
    await button('切換列表').click();
    assert.ok((await p.locator('#catalog').getAttribute('class')).includes('list'));
    await button('切換卡片').click();
    await card('alpha').locator('[data-action="favorite"]').click();
    assert.ok(p.url().endsWith('#tools'));
    await card('beta').locator('[data-action="pin"]').click();
    assert.deepEqual(await order(),['beta','alpha','gamma']);
    await card('beta').locator('[data-action="pin"]').click();
    await card('gamma').locator('[data-action="more"]').click();
    await button('複製網址').click();
    await text('已複製網址。').waitFor();
    assert.equal(await p.evaluate(() => navigator.clipboard.readText()),template + '?tool=gamma');
    await p.keyboard.press('Escape');
    assert.equal(await p.getByRole('dialog').isVisible(),false);
    await button('編輯排列').click();
    const from = await card('gamma').locator('[data-drag]').boundingBox();
    const to = await card('alpha').boundingBox();
    await p.mouse.move(from.x + 20,from.y + 20);
    await p.mouse.down();
    await p.mouse.move(to.x + to.width / 2,to.y + to.height / 2,{steps:8});
    await p.mouse.up();
    assert.deepEqual(await order(),['gamma','alpha','beta']);
    await card('beta').locator('[data-action="up"]').focus();
    await p.keyboard.press('Enter');
    assert.deepEqual(await order(),['gamma','beta','alpha']);
    await p.locator('#tool-sort').selectOption('name');
    await p.locator('#tool-sort').selectOption('custom');
    assert.deepEqual(await order(),['gamma','beta','alpha']);
    const box = await card('beta').boundingBox();
    await p.mouse.click(box.x + 6,box.y + box.height - 6);
    await p.waitForURL(template + '?tool=beta');
    assert.equal((await prefs()).usage.beta.count,1);
    await go('home');
    await p.locator('#recent [data-open="beta"]').waitFor();
    await go('favorites');
    await p.locator('#favorites [data-open="alpha"]').waitFor();
    await go('tools');
    await card('alpha').getByRole('link').focus();
    await p.keyboard.press('Enter');
    await p.waitForURL(template + '?tool=alpha');
  });

  await t.test('mobile navigation and touchscreen reorder', async () => {
    const mobile = await browser.newContext({viewport:{width:390,height:844}, hasTouch:true,isMobile:true,deviceScaleFactor:2});
    try {
      const page = await mobile.newPage();
      page.setDefaultTimeout(5000);
      await mockIndex(page);
      await go('tools',page);
      await text('3 項工具',page).waitFor();
      const nav = page.locator('#mobile-nav');
      await nav.getByRole('link',{name:'我的收藏'}).tap();
      await text('目前沒有收藏的工具。',page).waitFor();
      await page.locator('#mobile-menu summary').tap();
      await page.locator('#mobile-menu').getByRole('link',{name:'開發計畫'}).tap();
      await text('開發驗收項目',page).waitFor();
      await nav.getByRole('link',{name:'全部工具'}).tap();
      const edit = button('編輯排列',page);
      assert.ok((await edit.boundingBox()).height >= 44);
      await edit.tap();
      const from = await card('beta',page).locator('[data-drag]').boundingBox();
      const to = await card('alpha',page).boundingBox();
      const cdp = await mobile.newCDPSession(page);
      const touch = (type,x,y) => cdp.send('Input.dispatchTouchEvent',{
        type,touchPoints:type === 'touchEnd' ? [] : [{x,y}],
      });
      await touch('touchStart',from.x+20,from.y+20);
      await touch('touchMove',from.x,from.y+8);
      await touch('touchMove',to.x+to.width/2,to.y+to.height/2);
      await touch('touchEnd');
      assert.deepEqual(await order(page),['beta','alpha','gamma']);
      await cdp.detach();
      await page.reload();
      await card('beta',page).waitFor();
      assert.deepEqual(await order(page),['beta','alpha','gamma']);
    } finally { await mobile.close(); }
  });

  await t.test('personalization, storage, import, export and reset', async () => {
    await go('settings');
    const field = (name) => p.getByLabel(name,{exact:true});
    assert.equal(await field('粒子數').inputValue(),'250');
    assert.equal(await field('移動速度').inputValue(),'25');
    assert.equal(await field('星雲光暈').inputValue(),'50');
    assert.ok(await field('偶發流星').isChecked());
    await field('主題').selectOption('system');
    for (const [colorScheme, theme] of [['light','daybreak'],['dark','midnight']]) {
      await p.emulateMedia({colorScheme});
      await p.waitForFunction((value) => document.documentElement.dataset.theme === value,theme);
    }
    await field('動態背景').uncheck();
    assert.equal(await p.locator('#starfield').isVisible(),false);
    await field('動態背景').check();
    await field('動態效果').selectOption('reduced');
    assert.ok(await p.locator('html').evaluate((node) => node.classList.contains('reduced-motion')));
    await field('工具開啟方式').selectOption('new');
    const download = p.waitForEvent('download');
    await button('匯出 JSON').click();
    assert.equal((await download).suggestedFilename(),'skywind-toolbox-backup.json');
    const backup = await prefs();
    const upload = (data) => p.locator('#import-file').setInputFiles({
      name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data)),
    });
    await upload({version:1,preferences:{speed:101}});
    await text('背景設定超出可用範圍。').waitFor();
    assert.deepEqual(await prefs(),backup);
    await button('清除紀錄').click();
    await button('確認清除').click();
    assert.deepEqual((await prefs()).usage,{});
    assert.deepEqual((await prefs()).favorites,['alpha']);
    await button('恢復預設').click();
    await button('確認重設').click();
    assert.deepEqual((await prefs()).favorites,[]);
    await upload({version:1,preferences:backup});
    await text('已匯入設定與使用資料。').waitFor();
    await p.reload();
    assert.deepEqual(await prefs(),backup);
    await go('tools');
    const popup = context.waitForEvent('page');
    await card('alpha').getByRole('link').click();
    const newTab = await popup;
    await newTab.waitForURL(template + '?tool=alpha');
    await newTab.close();
  });

  await t.test('animation lifecycle and local lab metrics', async () => {
    const live = await browser.newPage({viewport:{width:1440,height:900}});
    try {
      await live.addInitScript(() => {
        const data = window.swtMetrics = {frames:0,lcp:0,cls:0,events:[]};
        const clear = CanvasRenderingContext2D.prototype.clearRect;
        CanvasRenderingContext2D.prototype.clearRect = function (...args) { if (this.canvas.id === 'starfield') data.frames++; return clear.apply(this,args); };

        new PerformanceObserver((bag) => { data.lcp = bag.getEntries().at(-1).startTime; })
          .observe({type:'largest-contentful-paint',buffered:true});
        new PerformanceObserver((bag) => {
          for (const item of bag.getEntries()) if (!item.hadRecentInput) data.cls += item.value;
        }).observe({type:'layout-shift',buffered:true});
        new PerformanceObserver((bag) => {
          data.events.push(...bag.getEntries().filter((item) => item.interactionId).map((item) => item.duration));
        }).observe({type:'event',buffered:true,durationThreshold:16});
      });
      await go('home',live);
      await text('目前有 5 項工具列於開發計畫。',live).waitFor();
      const frames = () => live.evaluate(() => window.swtMetrics.frames);
      const start = await frames();
      await live.waitForTimeout(1200);
      const drawn = await frames() - start;
      assert.ok(drawn >= 54 && drawn <= 78, 'canvas draws in 1.2 seconds: ' + drawn);
      await live.evaluate(() => {
        Object.defineProperty(document,'hidden',{value:true,configurable:true});
        document.dispatchEvent(new Event('visibilitychange'));
      });
      const paused = await frames();
      await live.waitForTimeout(160);
      assert.equal(await frames(),paused);
      await live.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
      await live.emulateMedia({reducedMotion:'reduce'});
      await live.waitForTimeout(80);
      const reduced = await frames();
      await live.waitForTimeout(160);
      assert.equal(await frames(),reduced);
      await button('切換至晨曦天光',live).click();
      await live.getByRole('link',{name:'網站設定',exact:true}).click();
      await live.getByLabel('動態背景',{exact:true}).uncheck();
      assert.equal(await live.locator('#starfield').isVisible(),false);
      const data = await live.evaluate(() => window.swtMetrics);
      assert.ok(data.lcp > 0 && data.lcp <= 2500);
      assert.ok(data.cls <= .1);
      assert.ok(data.events.every((event) => event <= 200));
      t.diagnostic(JSON.stringify({browser:browser.version(), canvasDrawsPerSecond:Math.round(drawn/1.2),
        lcpMs:data.lcp,cls:data.cls,longestObservedInteractionMs:data.events.length ? Math.max(...data.events) : null}));
    } finally { await live.close(); }
  });
  assert.deepEqual(errors,[]);
});
