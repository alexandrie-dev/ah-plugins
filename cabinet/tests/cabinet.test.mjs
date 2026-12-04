import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

const bundle = await readFile(new URL('../dist/ui.js', import.meta.url), 'utf8');
// The plugin bundle runs unchanged. The fixture supplies the native SDK and keeps its workspace across reloads.
function mountFixture(mount) {
  const snapshot = () => JSON.parse(localStorage.workspace);
  window.calls = [];
  window.previews = [];
  mount(document.getElementById('root'), {
    storage: {
      async load() {
        if (window.failLoad) {
          window.failLoad = false;
          throw Error('load failed');
        }
        if (window.delayLoad) await new Promise(resolve => { window.completeLoad = resolve; });
        return snapshot();
      },
      async save({ revision, data }) {
        if (window.delayNextSave) {
          window.delayNextSave = false;
          await new Promise(resolve => { window.completeSave = resolve; });
        }
        if (snapshot().revision !== revision) throw Object.assign(Error('changed'), { code: 'conflict' });
        const next = crypto.randomUUID().replaceAll('-', '');
        localStorage.workspace = JSON.stringify({ revision: next, data });
        return { revision: next };
      },
    },
    secretary: {
      async openChat(input) { window.calls.push(input); },
      async getProposal() {
        if (window.delayProposal) await new Promise(resolve => { window.completeProposal = resolve; });
        return localStorage.proposal ?? null;
      },
    },
    reportPreview: {
      async open(input) {
        if (window.failPreview) {
          window.failPreview = false;
          throw Error('preview failed');
        }
        window.previews.push(input);
      },
      resize(bounds) { window.previewBounds = bounds; },
      close() { window.previewBounds = null; },
    },
  });
}
const fixture = `<!doctype html><meta charset="utf-8"><main id="root"></main>
<script type="module">import { mount } from '/ui.js'; (${mountFixture})(mount);</script>`;
let browser;
before(async () => { browser = await chromium.launch({executablePath: process.env.CHROME_BIN || undefined}); });
after(async () => { await browser?.close(); });

const task = {id:'task',title:'Задача',description:'',boardId:'second',stage:'planned',priority:'normal',dueOn:'',
  details:{assignee:'Ирина',checklist:[{id:'one',text:'Проверить сборку',checked:false}]}};
const initial = {formatVersion:1,boards:[{id:'main',title:'Продукт'},{id:'second',title:'Разработка'}],cards:[task],reports:[]};

async function open(t, {state=initial, width=1200, fail=false}={}) {
  const page = await browser.newPage({viewport:{width,height:760}});
  t.after(() => page.context().close());
  page.setDefaultTimeout(8000);
  await page.addInitScript(({state,fail}) => {
    if (!localStorage.workspace) {
      localStorage.workspace = JSON.stringify({revision:'1234567890abcdef1234567890abcdef',data:JSON.stringify(state)});
      window.failLoad = fail;
    }
  }, {state,fail});
  await page.route('http://localhost/**', route => {
    const script = route.request().url().endsWith('/ui.js');
    return route.fulfill({contentType:script?'text/javascript':'text/html; charset=utf-8',body:script?bundle:fixture});
  });
  await page.goto('http://localhost/');
  return page;
}
const button = (page,name) => page.getByRole('button',{name,exact:true});
const tab = (page,id) => page.locator('nav [data-page="'+id+'"]');
const saved = page => page.evaluate(() => JSON.parse(JSON.parse(localStorage.workspace).data));
async function editTicket(page) {
  await tab(page,'cards').click();
  await button(page,task.title).click();
  await page.getByLabel('Действия с карточкой').click();
  await button(page,'Изменить карточку').click();
}

test('ticket edits survive checklist saves and discussion tab changes', async t => {
  const page = await open(t);
  await editTicket(page);
  await page.locator('.cab-ticket-edit-title').fill('Новый заголовок');
  await page.getByRole('tab',{name:'Активность'}).click();
  assert.equal(await page.locator('.cab-ticket-edit-title').inputValue(),'Новый заголовок');
  await page.locator('[data-check-id="one"]').check();
  await page.waitForFunction(() => JSON.parse(JSON.parse(localStorage.workspace).data).cards[0].details.checklist[0].checked);
  await button(page,'Сохранить').click();
  await page.getByRole('heading',{name:'Новый заголовок'}).waitFor();
  assert.equal((await saved(page)).cards[0].details.checklist[0].checked,true);
});

test('secretary receives the selected ticket and can apply a proposal after reopening', async t => {
  const page = await open(t);
  await tab(page,'cards').click();
  await button(page,task.title).click();
  await button(page,'Секретарь').click();
  const first = await page.evaluate(() => calls.at(-1));
  assert.equal(first.context.boardId,task.boardId);
  assert.equal(first.context.workspace.cards[0].details.assignee,'Ирина');
  await page.evaluate(revision => { localStorage.proposal=JSON.stringify({revision,reply:'Готово',
    changes:[{op:'card.update',id:'task',title:'Проверено',stage:'review'}]}); }, first.revision);
  await page.reload();
  await button(page,'Секретарь').click();
  assert.equal(await page.evaluate(() => calls.at(-1).revision),first.revision);
  await button(page,'Забрать правки/отчёт').click();
  await page.getByText('Название — Проверено', { exact: false }).waitFor();
  await button(page,'Применить').click();
  await page.waitForFunction(() => JSON.parse(JSON.parse(localStorage.workspace).data).cards[0].title==='Проверено');
  const updated = (await saved(page)).cards[0];
  assert.equal(updated.stage,'review');
  assert.ok(updated.details.activity.some(entry => entry.text.includes('На проверке')));
  await button(page,'Забрать правки/отчёт').click();
  await page.getByText('Кабинет изменился.',{exact:false}).waitFor();
});

test('a failed initial load and a conflicting save can recover without overwriting newer data', async t => {
  const page = await open(t,{fail:true});
  await button(page,'Повторить').click();
  await editTicket(page);
  await page.locator('.cab-ticket-edit-title').fill('Несохранённое');
  await page.evaluate(() => {
    const disk=JSON.parse(localStorage.workspace), data=JSON.parse(disk.data);
    data.cards[0].title='Из другого окна'; localStorage.workspace=JSON.stringify({revision:'newer',data:JSON.stringify(data)});
  });
  await button(page,'Сохранить').click();
  await button(page,'Загрузить актуальные данные').click();
  await tab(page,'cards').click();
  await button(page,'Из другого окна').waitFor();
  assert.equal((await saved(page)).cards[0].title,'Из другого окна');
});

test('a ticket cannot resubmit its stale draft while conflict recovery loads', async t => {
  const page = await open(t);
  await editTicket(page);
  await page.locator('.cab-ticket-edit-title').fill('Старый черновик');
  await page.evaluate(() => {
    const data = JSON.parse(JSON.parse(localStorage.workspace).data);
    data.cards[0].title = 'Из другого окна';
    localStorage.workspace = JSON.stringify({ revision: 'newer', data: JSON.stringify(data) });
    window.delayLoad = true;
  });
  await button(page, 'Сохранить').click();
  await button(page, 'Загрузить актуальные данные').click();
  await page.waitForFunction(() => typeof window.completeLoad === 'function');
  // Exercise an already queued submit even if the form has become inert.
  await page.locator('.cab-ticket-edit').evaluate(form => form.requestSubmit());
  await page.evaluate(() => window.completeLoad());
  await page.locator('.cab-ticket-edit').waitFor({ state: 'detached' });
  assert.equal((await saved(page)).cards[0].title, 'Из другого окна');
});

test('filtered keyboard moves use the full column order for insertion', async t => {
  const cards = ['A', 'B', 'C'].map((letter, index) => ({
    ...task, id: letter.toLowerCase(), title: (index < 2 ? 'Видна ' : '') + letter, boardId: 'main',
  }));
  const page = await open(t, { state: { ...initial, cards } });
  await tab(page, 'board').click();
  await page.getByRole('searchbox').fill('Видна');
  const title = page.locator('[data-card="a"] .cab-card-title');
  await title.focus();
  await page.keyboard.press('Alt+ArrowDown');
  await page.waitForFunction(() => JSON.parse(JSON.parse(localStorage.workspace).data).cards[0].id === 'b');
  assert.deepEqual((await saved(page)).cards.map(card => card.id), ['b', 'a', 'c']);
  await page.keyboard.press('Alt+ArrowUp');
  await page.waitForFunction(() => JSON.parse(JSON.parse(localStorage.workspace).data).cards[0].id === 'a');
  assert.deepEqual((await saved(page)).cards.map(card => card.id), ['a', 'b', 'c']);
});

async function assertDocumentFillsPage(page) {
  await page.waitForFunction(() => {
    const bounds = window.previewBounds;
    const top = document.querySelector('.cab-toolbar').getBoundingClientRect().bottom;
    return bounds && bounds.x === 0 && Math.abs(bounds.y - top) < 1
      && bounds.width === innerWidth && Math.abs(bounds.y + bounds.height - innerHeight) < 1;
  });
  assert.equal(await page.getByRole('searchbox').count(), 0);
}

test('open a report from search, resize the document and return to the same entry', async t => {
  const reports = Array.from({length:24}, (_,i) => ({id:'r'+i,title:'Отчёт '+i,html:'<p>'+i+'</p>',createdAt:'2026-01-01'}));
  const page = await open(t, {width:480,state:{...initial,reports}});
  await tab(page, 'reports').click();
  await page.getByRole('searchbox').fill('Отчёт 2');
  const entry = page.getByRole('button', {name:/Отчёт 23/});
  await entry.focus();
  await page.keyboard.press('Enter');
  await assertDocumentFillsPage(page);
  assert.equal(await page.evaluate(() => previews.at(-1).html), reports[23].html);
  await page.setViewportSize({width:1320,height:610});
  await assertDocumentFillsPage(page);
  await button(page, 'Все отчёты').click();
  assert.ok(await entry.evaluate(node => document.activeElement === node));
  assert.equal(await page.getByRole('searchbox').inputValue(), 'Отчёт 2');
  assert.equal(await page.evaluate(() => window.previewBounds), null);
});

test('open the sole report on entry and display a newly added report', async t => {
  const report = {id:'r',title:'Стратегия',html:'<h1>Стратегия</h1>',createdAt:'2026-01-01'};
  const page = await open(t, {state:{...initial,reports:[report]}});
  await tab(page, 'reports').click();
  await assertDocumentFillsPage(page);
  assert.equal(await page.evaluate(() => previews.at(-1).html), report.html);
  await button(page, 'Все отчёты').click();
  await button(page, 'Добавить отчёт').click();
  await page.getByLabel('Название', {exact:true}).fill('План');
  await page.getByLabel('HTML', {exact:true}).fill('<p>Шаг 1</p>');
  await button(page, 'Добавить').click();
  await assertDocumentFillsPage(page);
  assert.equal(await page.evaluate(() => previews.at(-1).html), '<p>Шаг 1</p>');
  await tab(page, 'board').click();
  assert.equal(await page.evaluate(() => window.previewBounds), null);
});

test('edit and preview a saved dashboard, cancel a draft and keep its home assignment', async t => {
  const report = {id:'strategy', title:'Стратегия', createdAt:'2026-01-01',
    html:'<!doctype html><html lang="ru"><body><h1>План</h1><p>Инструкция</p><table><tr><td>Было</td></tr></table></body></html>'};
  const page = await open(t, {state:{...initial,reports:[report],homeReportId:report.id}});
  await button(page, 'Открыть дашборд').click();
  await button(page, 'Редактировать').click();
  await page.getByLabel('Скрыть абзац 1').check();
  await page.getByLabel('Тёмная палитра Кабинета').check();
  await page.getByText('Ячейки таблицы', {exact:true}).click();
  await page.getByLabel('Ячейка 1', {exact:true}).fill('Стало');
  await button(page, 'Предпросмотр').click();
  const draft = await page.evaluate(() => previews.at(-1).html);
  assert.match(draft, /<td>Стало<\/td>/);
  assert.match(draft, /data-cabinet-report-theme/);
  assert.match(draft, /<p[^>]*hidden[^>]*>Инструкция/);
  assert.deepEqual((await saved(page)).reports, [report]);
  await button(page, 'К правкам').click();
  await button(page, 'Сохранить').click();
  const workspace = await saved(page);
  const savedHtml = workspace.reports[0].html;
  assert.match(savedHtml, /<td>Стало<\/td>/);
  assert.match(savedHtml, /<p[^>]*data-cabinet-hidden[^>]*>Инструкция/);
  assert.equal(workspace.homeReportId, report.id);
  assert.equal(await page.evaluate(() => previews.at(-1).html), draft);
  await tab(page, 'reports').click();
  await button(page, 'Редактировать').click();
  assert.equal(await page.getByLabel('Скрыть абзац 1').isChecked(), true);
  await page.getByLabel('Скрыть абзац 1').uncheck();
  await page.getByLabel('Тёмная палитра Кабинета').uncheck();
  await button(page, 'Предпросмотр').click();
  const restored = await page.evaluate(() => previews.at(-1).html);
  assert.match(restored, /<p>Инструкция<\/p>/);
  assert.doesNotMatch(restored, /data-cabinet-report-theme/);
  await button(page, 'Отмена').click();
  assert.equal(await page.evaluate(() => previews.at(-1).html), draft);
  assert.equal((await saved(page)).reports[0].html, savedHtml);
});

test('reloading after a conflict replaces the draft preview with the saved report', async t => {
  const report = {id: 'strategy', title: 'Стратегия', html: '<p>Сохранённое</p>', createdAt: '2026-01-01'};
  const page = await open(t, {state: {...initial, reports: [report], homeReportId: report.id}});
  await button(page, 'Открыть дашборд').click();
  await button(page, 'Редактировать').click();
  await page.getByLabel('Абзац 1', {exact: true}).fill('Черновик');
  await button(page, 'Предпросмотр').click();
  assert.match(await page.evaluate(() => previews.at(-1).html), /Черновик/);
  const updatedHtml = '<p>Из другого окна</p>';
  await page.evaluate(html => {
    const workspace = JSON.parse(JSON.parse(localStorage.workspace).data);
    workspace.reports[0].html = html;
    localStorage.workspace = JSON.stringify({revision: 'newer', data: JSON.stringify(workspace)});
  }, updatedHtml);
  await button(page, 'Сохранить').click();
  await button(page, 'Загрузить актуальные данные').click();
  await button(page, 'Редактировать').waitFor();
  assert.equal(await page.evaluate(() => previews.at(-1).html), updatedHtml);
  assert.equal((await saved(page)).reports[0].html, updatedHtml);
});

test('applying a delayed secretary proposal preserves the report editor draft', async t => {
  const report = {id: 'strategy', title: 'Стратегия', html: '<p>Сохранённое</p>', createdAt: '2026-01-01'};
  const page = await open(t, {state: {...initial, reports: [report]}});
  await tab(page, 'reports').click();
  await button(page, 'Секретарь').click();
  await page.evaluate(() => {
    window.delayProposal = true;
    localStorage.proposal = JSON.stringify({
      revision: calls.at(-1).revision, reply: 'Правки',
      changes: [{op: 'card.update', id: 'task', title: 'Из секретаря'}],
    });
  });
  await button(page, 'Забрать правки/отчёт').click();
  await page.waitForFunction(() => typeof window.completeProposal === 'function');
  await button(page, 'Редактировать').click();
  const paragraph = page.getByLabel('Абзац 1', {exact: true});
  await paragraph.fill('Черновик');
  await button(page, 'Предпросмотр').click();
  const draft = await page.evaluate(() => previews.at(-1).html);
  await page.evaluate(() => window.completeProposal());
  const dialog = page.getByRole('dialog', {name: 'Предложение секретаря'});
  await button(dialog, 'Применить').click();
  await dialog.waitFor({state: 'detached'});
  assert.equal((await saved(page)).cards[0].title, 'Из секретаря');
  assert.equal(await page.evaluate(() => previews.at(-1).html), draft);
  await button(page, 'К правкам').click();
  assert.equal(await paragraph.inputValue(), 'Черновик');
  await button(page, 'Сохранить').click();
  await button(page, 'Редактировать').waitFor();
  assert.equal((await saved(page)).reports[0].html, draft);
});

async function previewFrame(page) {
  await page.evaluate(async () => {
    document.getElementById('report-preview-test')?.remove();
    const frame = document.createElement('iframe');
    frame.id = 'report-preview-test';
    frame.style.position = 'absolute';
    frame.style.left = '-1000px';
    const loaded = new Promise(resolve => { frame.onload = resolve; });
    frame.srcdoc = previews.at(-1).html;
    document.body.append(frame);
    await loaded;
  });
  return page.frameLocator('#report-preview-test');
}

async function previewParagraph(page) {
  const frame = await previewFrame(page);
  return frame.locator('.period').evaluate(paragraph => ({
    display: getComputedStyle(paragraph).display,
    markup: paragraph.innerHTML,
  }));
}

test('a saved Cabinet-hidden paragraph stays hidden despite report display rules', async t => {
  const report = {id: 'strategy', title: 'Стратегия', createdAt: '2026-01-01',
    html: '<style>.period { display: flex }</style><p class="period" data-cabinet-hidden hidden>Декабрь</p>'};
  const page = await open(t, {state: {...initial, reports: [report]}});
  await tab(page, 'reports').click();
  await assertDocumentFillsPage(page);
  assert.equal((await previewParagraph(page)).display, 'none');
  assert.equal((await saved(page)).reports[0].html, report.html);
});

test('hide and show a formatted paragraph without losing its markup or display style', async t => {
  const markup = '<span class="icon" aria-hidden="true">▣</span><strong>Декабрь</strong>';
  const report = {id: 'strategy', title: 'Стратегия', createdAt: '2026-01-01',
    html: '<p class="period" style="display: flex !important">' + markup + '</p>'};
  const page = await open(t, {state: {...initial, reports: [report]}});
  await tab(page, 'reports').click();
  await button(page, 'Редактировать').click();
  assert.equal(await page.getByLabel('Абзац 1', {exact: true}).count(), 0);
  const hide = page.getByLabel('Скрыть абзац 1');
  await hide.check();
  await page.getByLabel('Тёмная палитра Кабинета').check();
  await button(page, 'Предпросмотр').click();
  assert.deepEqual(await previewParagraph(page), {display: 'none', markup});
  await button(page, 'Сохранить').click();
  await button(page, 'Редактировать').click();
  assert.equal(await hide.isChecked(), true);
  await page.getByLabel('Тёмная палитра Кабинета').uncheck();
  await button(page, 'Предпросмотр').click();
  assert.deepEqual(await previewParagraph(page), {display: 'none', markup});
  await button(page, 'К правкам').click();
  await hide.uncheck();
  await button(page, 'Предпросмотр').click();
  assert.deepEqual(await previewParagraph(page), {display: 'flex', markup});
});

test('cleared report text stays editable without exposing originally hidden content', async t => {
  const report = {id: 'strategy', title: 'Стратегия', createdAt: '2026-01-01',
    html: '<p hidden>Скрытый текст</p><p class="period" style="display: flex">Декабрь</p>' +
      '<table><tr><th>Месяц</th><td>12</td><td></td></tr></table>'};
  const page = await open(t, {state: {...initial, reports: [report]}});
  const paragraph = page.getByLabel('Абзац 1', {exact: true});
  const hide = page.getByLabel('Скрыть абзац 1');
  const cell = page.getByLabel('Ячейка 2', {exact: true});
  const emptyCell = page.getByLabel('Ячейка 3', {exact: true});
  await tab(page, 'reports').click();
  await button(page, 'Редактировать').click();
  assert.equal(await paragraph.inputValue(), 'Декабрь');
  await paragraph.fill('');
  await page.getByText('Ячейки таблицы', {exact: true}).click();
  await cell.fill('');
  await button(page, 'Сохранить').click();
  await button(page, 'Редактировать').click();
  assert.equal(await paragraph.inputValue(), '');
  assert.equal(await hide.isChecked(), false);
  await hide.check();
  await hide.uncheck();
  await button(page, 'Предпросмотр').click();
  assert.equal((await previewParagraph(page)).display, 'none');
  await button(page, 'К правкам').click();
  await paragraph.fill('Январь');
  await page.getByText('Ячейки таблицы', {exact: true}).click();
  assert.equal(await cell.inputValue(), '');
  assert.equal(await emptyCell.inputValue(), '');
  await cell.fill('1');
  await emptyCell.fill('2026');
  await button(page, 'Сохранить').click();
  await button(page, 'Редактировать').waitFor();
  assert.deepEqual(await previewParagraph(page), {display: 'flex', markup: 'Январь'});
  const html = (await saved(page)).reports[0].html;
  assert.match(html, /<p hidden="">Скрытый текст<\/p>/);
  assert.match(html, /<td>1<\/td><td>2026<\/td>/);
});

test('the dark report palette keeps text readable on article and section panels', async t => {
  const legacyTheme = '<style data-cabinet-report-theme>body { color: #f5f4f8 !important } ' +
    'body p { color: inherit !important }</style>';
  const report = {id: 'strategy', title: 'Стратегия', createdAt: '2026-01-01',
    html: '<style>article, section { background: white } p { color: #222 }</style>' + legacyTheme +
      '<article><p>Обзор</p></article><section><p>Декабрь</p></section>'};
  const page = await open(t, {state: {...initial, reports: [report]}});
  async function panelColors() {
    const frame = await previewFrame(page);
    return frame.locator('article, section').evaluateAll(panels => panels.map(panel => ({
      background: getComputedStyle(panel).backgroundColor,
      color: getComputedStyle(panel.querySelector('p')).color,
    })));
  }
  const dark = {background: 'rgb(26, 26, 32)', color: 'rgb(245, 244, 248)'};
  const original = {background: 'rgb(255, 255, 255)', color: 'rgb(34, 34, 34)'};
  await tab(page, 'reports').click();
  await assertDocumentFillsPage(page);
  assert.deepEqual(await panelColors(), [dark, dark]);
  assert.equal((await saved(page)).reports[0].html, report.html);
  await button(page, 'Редактировать').click();
  const theme = page.getByLabel('Тёмная палитра Кабинета');
  await theme.uncheck();
  await button(page, 'Предпросмотр').click();
  assert.deepEqual(await panelColors(), [original, original]);
  await button(page, 'К правкам').click();
  await theme.check();
  await button(page, 'Предпросмотр').click();
  assert.deepEqual(await panelColors(), [dark, dark]);
});

test('keyboard moves retain focus for successive moves', async t => {
  const page = await open(t,{state:{...initial,cards:[{...task,boardId:'main'}]}});
  await tab(page,'board').click();
  const title=page.locator('[data-card="task"] .cab-card-title');
  await title.focus();
  await page.keyboard.press('Alt+ArrowRight');
  await page.locator('[data-stage="working"] .cab-card-title').waitFor();
  assert.equal(await title.evaluate(node => document.activeElement===node),true);
  await page.keyboard.press('Alt+ArrowRight');
  await page.locator('[data-stage="review"] .cab-card-title').waitFor();
});

test('keyboard moves queued against the same title advance twice and keep focus', async t => {
  const page = await open(t, { state: { ...initial, cards: [{ ...task, boardId: 'main' }] } });
  await tab(page, 'board').click();
  const title = page.locator('[data-card="task"] .cab-card-title');
  await title.focus();
  await page.evaluate(() => { window.delayNextSave = true; });
  await page.keyboard.press('Alt+ArrowRight');
  await page.waitForFunction(() => typeof window.completeSave === 'function');
  await page.keyboard.press('Alt+ArrowRight');
  await page.evaluate(() => window.completeSave());
  await page.locator('[data-stage="review"] .cab-card-title').waitFor();
  assert.ok(await title.evaluate(node => document.activeElement === node));
});

test('finishing a ticket save preserves the search in a different view', async t => {
  const page = await open(t);
  await editTicket(page);
  await page.locator('.cab-ticket-edit-title').fill('Сохранено');
  await page.evaluate(() => { window.delayNextSave = true; });
  await button(page, 'Сохранить').click();
  await page.waitForFunction(() => typeof window.completeSave === 'function');
  await tab(page, 'reports').click();
  const search = page.getByRole('searchbox');
  await search.fill('Отчёт');
  await page.evaluate(() => window.completeSave());
  await page.waitForFunction(() => JSON.parse(JSON.parse(localStorage.workspace).data).cards[0].title === 'Сохранено');
  assert.ok(await search.evaluate(node => node === document.activeElement));
  assert.equal(await search.inputValue(), 'Отчёт');
});

test('board and ticket pickers support keyboard selection and Escape inside a dialog', async t => {
  const page = await open(t);
  await tab(page, 'board').click();
  const boards = page.getByRole('combobox', { name: 'Доска' });
  await boards.click();
  await page.getByRole('listbox').waitFor();
  await boards.click();
  await page.getByRole('listbox').waitFor({ state: 'hidden' });
  await boards.focus();
  await page.keyboard.press('Space');
  const list = page.getByRole('listbox', { name: 'Доска' });
  await list.waitFor();
  assert.equal(await list.getByRole('option', { selected: true }).textContent(), 'Продукт');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.locator('[data-card="task"] .cab-card-title').waitFor();
  assert.equal(await boards.textContent(), 'Разработка');

  await button(page, 'Задача в колонке «В работе»').click();
  const dialog = page.getByRole('dialog');
  const priority = dialog.getByRole('combobox', { name: 'Приоритет' });
  await priority.click();
  await page.keyboard.press('End');
  await page.keyboard.press('Escape');
  assert.equal(await dialog.isVisible(), true);
  assert.equal(await priority.textContent(), 'Обычный');
  await priority.click();
  await page.getByRole('option', { name: 'Высокий' }).click();
  await dialog.getByLabel('Название').fill('Новая задача');
  await button(dialog, 'Создать').click();
  await dialog.waitFor({ state: 'detached' });
  const created = (await saved(page)).cards.find(card => card.title === 'Новая задача');
  assert.deepEqual([created.boardId, created.stage, created.priority], ['second', 'working', 'high']);
});

test('local and proposed duplicate board names leave the workspace intact', async t => {
  const page = await open(t);
  await tab(page, 'board').click();
  await page.getByLabel('Настройки доски').click();
  await button(page, 'Новая доска').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Название').fill('  разработка  ');
  await button(dialog, 'Создать').click();
  await dialog.getByRole('alert').getByText('уже есть', { exact: false }).waitFor();
  await button(dialog, 'Отмена').click();

  await button(page, 'Секретарь').click();
  await page.evaluate(() => {
    localStorage.proposal = JSON.stringify({ revision: calls.at(-1).revision, reply: 'Правки', changes: [
      { op: 'card.update', id: 'task', title: 'Не сохранять' }, { op: 'board.create', title: 'Разработка' },
    ] });
  });
  await button(page, 'Забрать правки/отчёт').click();
  await page.locator('.cab-toast-error').getByText('уже есть', { exact: false }).waitFor();
  assert.deepEqual(await saved(page), initial);
});

test('a large context keeps the selected ticket within the native SDK byte limit', async t => {
  const cards = Array.from({ length: 60 }, (_, i) => ({
    ...task, id: 'c' + i, title: 'Карточка ' + i, description: 'План '.repeat(4000),
  }));
  cards.at(-1).details = {
    ...task.details,
    comments: Array.from({ length: 140 }, (_, i) => ({
      id: 'comment-' + i, text: 'Текст '.repeat(250), createdAt: '2026-01-01',
    })),
  };
  const page = await open(t, { state: { ...initial, cards } });
  await tab(page, 'cards').click();
  await button(page, cards.at(-1).title).click();
  await button(page, 'Секретарь').click();
  const request = await page.evaluate(() => calls.at(-1));
  assert.ok(Buffer.byteLength(JSON.stringify(request)) <= 128 * 1024);
  assert.equal(request.context.truncated, true);
  const selected = request.context.workspace.cards.find(card => card.id === cards.at(-1).id);
  assert.equal(selected.details.assignee, 'Ирина');
  assert.equal(selected.details.comments.at(-1).id, 'comment-139');
});

test('an unchanged proposal survives remount and a failed native preview can retry', async t => {
  const page = await open(t);
  await button(page, 'Секретарь').click();
  await page.evaluate(() => {
    const trend = { title: 'Динамика', points: [
      { label: 'Начало', value: 10000000000 }, { label: 'Конец', value: 10000000001 },
    ] };
    localStorage.proposal = JSON.stringify({ revision: calls.at(-1).revision, reply: 'Дашборд готов',
      changes: [{ op: 'dashboard.create', title: 'Дашборд', data: { trend } }] });
  });
  await page.reload();
  await button(page, 'Забрать правки/отчёт').click();
  await button(page, 'Применить').click();
  await page.evaluate(() => { window.failPreview = true; });
  await button(page, 'Открыть дашборд').click();
  await page.getByText('preview failed').waitFor();
  await button(page, 'Открыть отчёт').click();
  await page.waitForFunction(() => previews.length === 1);
  const ticks = await page.evaluate(() => {
    const report = new DOMParser().parseFromString(previews[0].html, 'text/html');
    return [...report.querySelectorAll('.chart-scale span')].map(tick => tick.textContent);
  });
  assert.ok(ticks.length > 1);
  assert.equal(new Set(ticks).size, ticks.length);
  const workspace = await saved(page);
  assert.equal(workspace.reports[0].id, workspace.homeReportId);
});
