import type { Decision, Initiative, Launch, ProcessDependency, Task, Workspace } from './workspace.js';

type Item =
  | { kind: 'initiative'; value: Initiative }
  | { kind: 'task'; value: Task }
  | { kind: 'decision'; value: Decision }
  | { kind: 'launch'; value: Launch };

type Lane = 'prepare' | 'build' | 'review' | 'release';
type Tone = 'blue' | 'violet' | 'amber' | 'green' | 'red' | 'gray';
type Style = Record<string, string>;
type Link = ProcessDependency | { from: string; to: string; kind: 'related' };

interface MapNode {
  item: Item;
  lane: Lane;
  label: string;
  line: string;
  status: string;
  tone: Tone;
  resolved: boolean;
}

interface MapOptions {
  workspace: Workspace;
  initiative: Initiative;
  selectedId: string;
  controls: HTMLElement;
  actions: HTMLElement;
  shortcuts: ReadonlyArray<{ label: string; run: () => void }>;
  onSelect: (id: string) => void;
  onOpen: (item: Item) => void;
}

const ink = 'var(--journey-ink, #141518)';
const muted = 'var(--journey-muted, #646975)';
const border = 'var(--journey-border, #606a8029)';
const stageSurface = 'var(--journey-stage, #f5f6f8d9)';
const toneColor: Record<Tone, string> = {
  blue: '#375c98', violet: '#654d91', amber: '#865a1d', green: '#2d7456', red: '#a63f4a', gray: '#555b68',
};
const toneBackground: Record<Tone, string> = {
  blue: '#d9e7fb', violet: '#e8e1f5', amber: '#f4e7ca', green: '#deefe6', red: '#f5dade', gray: '#e8eaee',
};
const lanes: ReadonlyArray<{ id: Lane; label: string }> = [
  { id: 'prepare', label: 'Подготовка' },
  { id: 'build', label: 'Выполнение' },
  { id: 'review', label: 'Приёмка' },
  { id: 'release', label: 'Решения и запуск' },
];

function style(element: HTMLElement, properties: Style) {
  for (const [name, value] of Object.entries(properties)) element.style.setProperty(name, value);
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, properties: Style, ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  style(element, { 'box-sizing': 'border-box', ...properties });
  element.append(...children);
  return element;
}

function paragraph(value: string, properties: Style = {}) {
  return el('p', { margin: '0', 'overflow-wrap': 'anywhere', ...properties }, value);
}

function detail(label: string, value: string) {
  return el('div', { display: 'grid', gap: '3px' },
    paragraph(label, { color: muted, 'font-size': '11px' }),
    paragraph(value || 'Нет данных', { color: ink, 'font-size': '13px', 'white-space': 'pre-wrap' }));
}

export function journeyAvatar(label: string, index: number, size: number) {
  const colors = [
    ['#f0ded1', '#795446'], ['#cfd9eb', '#435c80'], ['#e7d5d2', '#814d62'],
    ['#ddd4e8', '#655783'], ['#e8dbc3', '#805d3a'], ['#cadcdb', '#416d6a'],
    ['#e7d2c2', '#86574b'], ['#d2dbe4', '#4d627a'],
  ];
  const [background, color] = colors[index % colors.length];
  const symbol = label === 'Codex' ? 'Cx' : label === 'Claude' ? 'Cl' : label.slice(0, 1);
  const avatar = el('span', {
    display: 'inline-grid', 'place-items': 'center', width: `${size}px`, height: `${size}px`,
    'flex-shrink': '0', 'border-radius': '50%', background, color, 'font-size': `${Math.round(size * 0.33)}px`,
    'font-weight': '700', 'line-height': '1',
  }, symbol);
  avatar.setAttribute('aria-hidden', 'true');
  return avatar;
}

function statusTag(value: string, tone: Tone) {
  return el('span', {
    display: 'inline-flex', 'align-items': 'center', gap: '5px', width: 'fit-content',
    background: toneBackground[tone], color: toneColor[tone], padding: '3px 6px',
    'border-radius': '5px', 'font-size': '10px', 'font-weight': '650', 'line-height': '1.2',
  }, value);
}

function describe(item: Item, dependencies: ProcessDependency[]): MapNode {
  switch (item.kind) {
    case 'initiative':
      return {
        item, lane: 'prepare', label: 'Инициатива', line: item.value.source || item.value.audience,
        status: item.value.kanbanStatus === 'done' ? 'Готово' : 'Цель',
        tone: 'violet', resolved: item.value.kanbanStatus === 'done',
      };
    case 'task': {
      const task = item.value;
      const running = task.stage === 'working' || task.stage === 'planned';
      const taskStatuses = {
        planned: ['В плане', 'gray'], working: ['В работе', 'blue'],
        review: ['На приёмке', 'amber'], accepted: ['Принята', 'green'],
      } as const;
      const [status, tone] = task.blocker && running ? ['Блокер', 'red'] as const : taskStatuses[task.stage];
      return {
        item, lane: running ? 'build' : 'review', label: task.agent || 'Задача',
        line: task.session || task.context, status, tone, resolved: task.stage === 'accepted',
      };
    }
    case 'decision': {
      const blocksWork = dependencies.some((dependency) => dependency.from === item.value.id && dependency.kind === 'blocks');
      return {
        item, lane: blocksWork ? 'prepare' : 'release', label: 'Решение',
        line: '', status: item.value.choice ? 'Решено' : 'Ждёт решения',
        tone: item.value.choice ? 'green' : 'amber', resolved: Boolean(item.value.choice),
      };
    }
    case 'launch':
      return {
        item, lane: 'release', label: 'Запуск', line: item.value.channel,
        status: item.value.stage === 'released' ? 'Выпущен' : item.value.stage === 'ready' ? 'Готов' : 'Черновик',
        tone: item.value.stage === 'released' ? 'green' : 'violet',
        resolved: item.value.stage === 'released',
      };
  }
}

function nodeLabel(node: MapNode) {
  return node.item.value.title;
}

export function renderProcessMap(options: MapOptions): { element: HTMLElement; dispose: () => void } {
  const { workspace, initiative } = options;
  const related = <T extends { initiativeId: string }>(items: T[]) => items.filter((item) => item.initiativeId === initiative.id);
  const items: Item[] = [
    { kind: 'initiative', value: initiative },
    ...related(workspace.tasks).map((value): Item => ({ kind: 'task', value })),
    ...related(workspace.decisions).map((value): Item => ({ kind: 'decision', value })),
    ...related(workspace.launches).map((value): Item => ({ kind: 'launch', value })),
  ];
  const ids = new Set(items.map((item) => item.value.id));
  const explicitLinks = workspace.processDependencies.filter(({ from, to }) => from !== to && ids.has(from) && ids.has(to));
  const wired = new Set(explicitLinks.flatMap(({ from, to }) => [from, to]));
  const links: Link[] = [...explicitLinks];
  for (const item of items.slice(1)) {
    if (!wired.has(item.value.id)) links.push({ from: initiative.id, to: item.value.id, kind: 'related' });
  }
  const nodes = new Map(items.map((item) => [item.value.id, describe(item, explicitLinks)]));
  const laneIndex = (id: string) => lanes.findIndex((lane) => lane.id === nodes.get(id)?.lane);
  const extendedLinks = new Map(links.filter(({ from, to }) => Math.abs(laneIndex(from) - laneIndex(to)) > 1)
    .map((link, index) => [link, index % 6]));
  const cards = new Map<string, HTMLButtonElement>();
  const primaryRelease = [...nodes.values()].find((entry) => entry.lane === 'release');
  let selected = nodes.has(options.selectedId) ? options.selectedId : primaryRelease?.item.value.id ?? initiative.id;
  let frame = 0;
  const avatarIndex = new Map(items.map((item, index) => [item.value.id, index]));

  const canvas = el('canvas', { position: 'absolute', inset: '0', width: '100%', height: '100%', 'pointer-events': 'none', 'z-index': '1' });
  canvas.setAttribute('aria-hidden', 'true');
  const grid = el('div', {
    position: 'relative', 'min-width': '800px', display: 'grid', gap: '23px',
    'grid-template-columns': 'repeat(3, minmax(0, 1fr)) minmax(0, 0.99fr)',
    padding: '0 28px 16px',
  }, canvas);
  grid.dataset.processGraph = 'true';

  const inspector = el('div', {
    display: 'grid', 'align-content': 'start', gap: '12px', padding: '20px', 'min-width': '0',
  });
  inspector.setAttribute('aria-label', 'Детали выбранной карточки');
  const dialog = el('dialog', {
    width: 'min(415px, calc(100vw - 26px))', 'max-height': 'calc(100vh - 30px)', padding: '0',
    border: `1px solid ${border}`, 'border-radius': '22px', background: 'var(--journey-detail, #f6f7fb)',
    color: ink, 'box-shadow': '0 18px 65px #29364d36',
  }, inspector);
  dialog.setAttribute('aria-label', 'Карточка процесса');

  const roster = el('div', {
    display: 'flex', 'align-items': 'flex-start', 'justify-content': 'center', gap: '3px', padding: '0 8px 9px',
    background: 'var(--journey-roster, #d5d7da)', 'border-radius': '0 0 22px 22px', 'min-width': '0',
  });
  roster.setAttribute('aria-label', 'Карточки инициативы');
  for (const item of items.slice(1, 9)) {
    const id = item.value.id;
    const entry = nodes.get(id);
    if (!entry) continue;
    const count = item.kind === 'task' ? item.value.criteria.length : links.filter((link) => link.from === id || link.to === id).length;
    const badge = entry.status === 'Блокер' || entry.status === 'Ждёт решения' ? '#c96876' : '#7798d0';
    const rosterButton = el('button', {
      display: 'grid', 'justify-items': 'center', padding: '0', cursor: 'pointer',
      border: '0', background: 'transparent', color: ink, font: 'inherit',
    }, journeyAvatar(entry.label, avatarIndex.get(id) ?? 0, 39),
    el('span', {
      display: 'grid', 'place-items': 'center', width: '15px', height: '15px',
      'margin-top': '-1px', 'border-radius': '50%', background: count ? badge : stageSurface,
      color: count ? '#fff' : muted, 'font-size': '8px', 'line-height': '1',
    }, count ? String(count) : '+'));
    rosterButton.type = 'button';
    rosterButton.title = entry.item.value.title;
    rosterButton.setAttribute('aria-label', `Карточка: ${entry.item.value.title}`);
    rosterButton.addEventListener('click', () => select(id, true));
    roster.append(rosterButton);
  }

  const tools = el('header', {
    display: 'grid', 'grid-template-columns': 'minmax(0, 1fr) auto minmax(0, 1fr)',
    'align-items': 'start', gap: '4px', 'min-width': '800px', height: '81px', padding: '0 28px',
  }, options.controls, roster, options.actions);
  const graph = el('section', {
    'min-width': '0', background: 'var(--journey-surface, #eef0f665)',
    'border-radius': '29px', overflow: 'hidden',
  }, el('div', { overflow: 'auto', 'min-width': '0' }, tools, grid));
  const layout = el('div', { 'min-width': '0' }, graph, dialog);

  for (const lane of lanes) {
    const laneNodes = [...nodes.values()].filter((node) => node.lane === lane.id);
    const outcome = lane.id === 'release';
    const prepare = lane.id === 'prepare';
    const column = el('section', {
      display: 'grid', 'grid-template-rows': 'minmax(258px, auto) auto',
      gap: '13px', 'min-width': '0', position: 'relative',
    });
    column.dataset.processLane = lane.id;
    const body = el('div', {
      display: 'grid', 'align-content': prepare ? 'stretch' : 'start',
      'grid-template-columns': outcome ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)',
      gap: outcome ? '5px' : '0',
      'min-width': '0', 'min-height': '258px', padding: outcome ? '12px' : prepare ? '14px 12px' : '10px 10px',
      background: outcome ? 'transparent' : stageSurface,
      border: outcome ? '1px solid var(--journey-outcome-border, #f9faff59)' : '0',
      'border-radius': '27px',
    });
    for (const [index, node] of laneNodes.entries()) {
      const id = node.item.value.id;
      const toolIndex = avatarIndex.get(id) ?? 0;
      const card = outcome ? outputTile(nodeLabel(node), () => select(id, true))
        : stepRow(nodeLabel(node), node.label, node.status, toolIndex, prepare, index, () => select(id, true));
      card.dataset.processNode = id;
      card.setAttribute('aria-label', nodeLabel(node));
      cards.set(id, card);
      body.append(card);
      if (!prepare && !outcome && node.item.kind === 'task') {
        for (const criterion of node.item.value.criteria) {
          body.append(stepRow(
            criterion.title, node.label,
            criterion.verdict === 'passed' ? 'Проверено' : criterion.verdict === 'failed' ? 'Не пройдено' : 'Критерий',
            toolIndex, false, 0, () => select(id, true),
          ));
        }
      }
    }
    if (outcome) {
      for (const shortcut of options.shortcuts.slice(0, Math.max(0, 6 - laneNodes.length))) {
        body.append(outputTile(shortcut.label, shortcut.run));
      }
    } else if (!laneNodes.length) {
      body.append(paragraph('Нет карточек', { padding: '10px', color: muted, 'font-size': '11px' }));
    }
    column.append(body, paragraph(lane.label, {
      color: ink, 'text-align': 'center', 'font-size': '11px', 'font-weight': '550',
    }));
    grid.append(column);
  }

  function outputTile(label: string, run: () => void) {
    const button = el('button', {
      display: 'grid', 'align-content': 'center', 'min-height': '72px', 'min-width': '0', 'text-align': 'left',
      padding: '10px 9px', color: ink, background: stageSurface, border: '0', position: 'relative', 'z-index': '2',
      'border-radius': '17px', cursor: 'pointer', font: 'inherit', 'font-size': '10px',
      'overflow-wrap': 'anywhere', 'line-height': '1.3',
    }, label);
    button.type = 'button';
    button.addEventListener('click', run);
    return button;
  }

  function stepRow(label: string, actor: string, status: string, index: number, tall: boolean, position: number, run: () => void) {
    const button = el('button', {
      display: tall ? 'flex' : 'grid',
      'flex-direction': 'column', 'grid-template-columns': '35px minmax(0, 1fr) 28px',
      'align-items': tall ? 'stretch' : 'center', gap: tall ? '11px' : '7px',
      width: '100%', padding: tall ? '9px 6px' : '4px 2px',
      'min-height': tall ? '100px' : '47px', 'text-align': 'left',
      color: ink, background: 'none', border: '0',
      'border-top': tall && position > 0 ? `1px solid ${border}` : '0',
      'border-radius': tall ? '0' : '8px', cursor: 'pointer', font: 'inherit',
    });
    const symbol = el('span', {
      display: 'inline-grid', 'place-items': 'center', width: '27px', height: '27px', 'flex-shrink': '0',
      border: `1px solid ${border}`, 'border-radius': '50%', color: ink, 'font-size': '12px',
    }, status === 'Принята' || status === 'Проверено' ? '✓' : '⋯');
    symbol.setAttribute('aria-hidden', 'true');
    const avatar = journeyAvatar(actor, index, tall ? 38 : 33);
    const copy = paragraph(label, {
      'font-size': tall ? '11px' : '10px', 'line-height': '1.24',
      'font-weight': tall || status === 'Блокер' || status === 'На приёмке' ? '650' : '530',
    });
    if (tall) {
      symbol.textContent = '▦';
      style(symbol, { width: '39px', height: '39px', 'font-size': '15px' });
      button.append(el('span', { display: 'flex', 'justify-content': 'space-between', 'align-items': 'center' }, avatar, symbol), copy);
    }
    else button.append(avatar, copy, symbol);
    button.title = `${label} · ${status}`;
    button.type = 'button';
    button.addEventListener('click', run);
    return button;
  }

  function select(id: string, open: boolean) {
    const node = nodes.get(id);
    if (!node) return;
    selected = id;
    for (const [cardId, card] of cards) {
      const active = cardId === id;
      const outcome = nodes.get(cardId)?.lane === 'release';
      card.setAttribute('aria-pressed', String(active));
      card.style.color = active && outcome ? 'var(--journey-active-text, #fff)' : ink;
      card.style.background = active
        ? outcome ? 'var(--journey-active, #070809)' : 'var(--journey-selected, #e5ebf9)'
        : outcome ? stageSurface : 'transparent';
    }
    renderInspector(node);
    options.onSelect(id);
    if (open && !dialog.open) dialog.showModal();
    scheduleDraw();
  }

  function renderInspector(node: MapNode) {
    const item = node.item;
    const id = item.value.id;
    const relatedLinks = links.filter((link) => link.from === id || link.to === id);
    inspector.dataset.processDetail = id;
    inspector.replaceChildren(
      paragraph(node.label, { color: muted, 'font-size': '11px' }),
      el('h2', { margin: '0', color: ink, 'font-size': '17px', 'line-height': '1.26', 'overflow-wrap': 'anywhere' }, nodeLabel(node)),
      statusTag(node.status, node.tone),
      ...inspectorFields(item),
    );
    if (relatedLinks.length) {
      const list = el('div', {
        display: 'grid', gap: '5px', padding: '9px 0 0', 'border-top': `1px solid ${border}`,
      }, paragraph('Связанные карточки', { color: muted, 'font-size': '11px' }));
      for (const link of relatedLinks) {
        const other = nodes.get(link.from === id ? link.to : link.from);
        if (!other) continue;
        const action = el('button', {
          padding: '3px 0', border: '0', background: 'none', color: `var(--journey-link, ${toneColor.blue})`,
          cursor: 'pointer', font: 'inherit', 'font-size': '11px', 'text-align': 'left',
        }, nodeLabel(other));
        action.type = 'button';
        action.addEventListener('click', () => {
          const nextId = other.item.value.id;
          select(nextId, false);
        });
        list.append(action);
      }
      inspector.append(list);
    }
    const actions = { initiative: 'Открыть инициативу', task: 'Открыть задачу', decision: 'Открыть решение', launch: 'Открыть запуск' };
    const open = el('button', {
      width: '100%', padding: '8px 10px', border: '1px solid #ffffff24', 'border-radius': '7px',
      cursor: 'pointer', background: 'var(--journey-active, #111215)', color: 'var(--journey-active-text, #fff)', font: 'inherit', 'font-size': '12px', 'font-weight': '650',
    }, actions[item.kind]);
    open.type = 'button';
    open.dataset.processOpen = item.kind;
    open.addEventListener('click', () => {
      dialog.close();
      options.onOpen(item);
    });
    const close = el('button', {
      padding: '8px 12px', border: `1px solid ${border}`, 'border-radius': '7px',
      cursor: 'pointer', background: 'none', color: ink, font: 'inherit', 'font-size': '12px',
    }, 'Закрыть');
    close.type = 'button';
    close.addEventListener('click', () => dialog.close());
    inspector.append(el('div', { display: 'flex', gap: '8px' }, close, open));
  }

  function draw() {
    frame = 0;
    const bounds = grid.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(bounds.width * ratio);
    canvas.height = Math.round(bounds.height * ratio);
    const context = canvas.getContext('2d');
    if (!context) return;
    context.scale(ratio, ratio);
    const ordered = [...links].sort((a, b) => Number(a.from === selected || a.to === selected) - Number(b.from === selected || b.to === selected));
    for (const link of ordered) {
      const from = cards.get(link.from)?.getBoundingClientRect();
      const to = cards.get(link.to)?.getBoundingClientRect();
      if (!from || !to) continue;
      const sameLane = nodes.get(link.from)?.lane === nodes.get(link.to)?.lane;
      const rightwards = to.left >= from.right;
      const startX = (sameLane || rightwards ? from.right : from.left) - bounds.left;
      const endX = (sameLane ? to.right : rightwards ? to.left : to.right) - bounds.left;
      const startY = (from.top + from.bottom) / 2 - bounds.top;
      const endY = (to.top + to.bottom) / 2 - bounds.top;
      const direction = !sameLane && rightwards ? 1 : -1;
      const bend = sameLane ? 16 : Math.min(56, Math.max(10, Math.abs(endX - startX) / 2));
      const blocks = link.kind === 'blocks' && !nodes.get(link.from)?.resolved && !nodes.get(link.to)?.resolved;
      const related = link.kind === 'related';
      const color = blocks ? '#bc6376' : related ? '#9598ac' : '#789ad5';
      context.strokeStyle = color;
      context.fillStyle = color;
      context.globalAlpha = link.from === selected || link.to === selected ? 0.92 : 0.57;
      context.lineWidth = 1.45;
      context.setLineDash(blocks ? [4, 4] : related ? [2, 4] : []);
      context.beginPath();
      context.moveTo(startX, startY);
      const track = extendedLinks.get(link);
      if (track === undefined) {
        context.bezierCurveTo(
          startX + (sameLane ? bend : direction * bend), startY,
          endX - direction * bend, endY, endX, endY,
        );
      } else {
        const entry = startX + 9 * direction;
        const exit = endX - 9 * direction;
        const trackY = bounds.height - 29 - track * 5;
        context.arcTo(entry, startY, entry, trackY, 5);
        context.arcTo(entry, trackY, exit, trackY, 6);
        context.arcTo(exit, trackY, exit, endY, 6);
        context.arcTo(exit, endY, endX, endY, 5);
        context.lineTo(endX, endY);
      }
      context.stroke();
      context.setLineDash([]);
      context.beginPath();
      context.moveTo(endX, endY);
      context.lineTo(endX - direction * 5, endY - 3);
      context.lineTo(endX - direction * 5, endY + 3);
      context.closePath();
      context.fill();
    }
  }

  function scheduleDraw() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  const observer = new ResizeObserver(scheduleDraw);
  observer.observe(grid);
  for (const card of cards.values()) observer.observe(card);
  select(selected, false);
  return { element: layout, dispose: () => { observer.disconnect(); cancelAnimationFrame(frame); } };
}

function inspectorFields(item: Item): HTMLElement[] {
  switch (item.kind) {
    case 'initiative':
      return [
        detail('Проблема', item.value.problem),
        detail('Сигнал', item.value.source),
        detail('Целевой результат', [item.value.metric, item.value.target].filter(Boolean).join(' · ')),
      ];
    case 'task': {
      const task = item.value;
      const fields = [detail('Сессия', task.session || task.agent)];
      if (task.blocker) fields.push(detail('Блокер', task.blocker));
      const criteria = el('div', { display: 'grid', gap: '7px' },
        paragraph('Критерии приёмки', { color: muted, 'font-size': '11px' }));
      if (!task.criteria.length) criteria.append(paragraph('Критерии пока не заданы.', { color: muted, 'font-size': '12px' }));
      for (const criterion of task.criteria) {
        const tone = criterion.verdict === 'passed' ? 'green' : criterion.verdict === 'failed' ? 'red' : 'amber';
        const label = criterion.verdict === 'passed' ? 'Подтверждён' : criterion.verdict === 'failed' ? 'Не выполнен' : 'Нет данных';
        const row = el('div', {
          display: 'grid', gap: '4px', padding: '7px 8px', 'border-radius': '7px', background: 'var(--journey-selected, #e5ebf9)',
        }, paragraph(criterion.title, { color: ink, 'font-size': '11px', 'font-weight': '620' }), statusTag(label, tone));
        if (criterion.evidence) row.append(paragraph(criterion.evidence, { color: muted, 'font-size': '11px' }));
        criteria.append(row);
      }
      fields.push(criteria);
      if (task.environment) fields.push(detail('Среда проверки', task.environment));
      return fields;
    }
    case 'decision':
      return [
        detail('Почему сейчас', item.value.reason),
        detail('Варианты', [item.value.optionA, item.value.optionB].filter(Boolean).join('\n')),
        detail(item.value.choice ? 'Выбрано' : 'Рекомендация', item.value.choice || item.value.recommendation),
      ];
    case 'launch':
      return [
        detail('Аудитория и канал', [item.value.audience, item.value.channel].filter(Boolean).join(' · ')),
        detail('Польза', item.value.promise),
        detail(item.value.outcome ? 'Результат' : 'Дата замера', item.value.outcome || item.value.measureOn),
      ];
  }
}
