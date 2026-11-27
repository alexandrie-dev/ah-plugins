import {
  createDemoWorkspace, createEmptyWorkspace,
  type Criterion, type Decision, type Horizon, type Initiative, type KanbanStatus, type Launch,
  type LaunchStage, type RoadmapBoard, type Settings, type Stage, type Task, type Verdict,
} from './workspace.js';
import { renderWeeklyOverview } from './overview-html.js';
import { journeyAvatar, renderProcessMap } from './process-map.js';
import { renderProcessSummary } from './process-summary.js';
import { connectSecretaryChat, type WorkspaceSdk } from './secretary-chat.js';
import weeklyOverview from './weekly-overview.html';

type Style = Record<string, string>;
type Child = Node | string | null | false;
type Route = 'process' | 'overview' | 'roadmap' | 'tasks' | 'decisions' | 'launch' | 'settings';
type Tone = 'green' | 'amber' | 'slate' | 'rose';
type Field = {
  key: string;
  label: string;
  value?: string | number;
  kind?: 'textarea' | 'number';
  options?: ReadonlyArray<readonly [string, string]>;
  required?: boolean;
  hint?: string;
  min?: number;
  max?: number;
};

const palette = {
  canvas: '#000000', panel: '#111111', quiet: '#171717', raised: '#1c1c1c',
  selected: '#2a2a2a', field: '#1e1e1e', dock: 'rgba(20, 20, 20, 0.94)',
  text: '#f5f5f5', muted: '#a3a3a3', dim: '#8f8f8f', border: '#ffffff1a',
  fieldBorder: '#ffffff24', selectedBorder: '#ffffff30',
  accent: '#346bf1', accentHover: '#3061d9', accentText: '#83baff', accentSurface: '#141d2b',
  amber: '#312108', amberText: '#ffd08a', slate: '#21242b', slateText: '#c7cbd6',
  rose: '#301214', roseText: '#ff989b', green: '#142922', greenText: '#8be1bc',
};
const tones: Record<Tone, [string, string]> = {
  green: [palette.green, palette.greenText],
  amber: [palette.amber, palette.amberText],
  slate: [palette.slate, palette.slateText],
  rose: [palette.rose, palette.roseText],
};
const stageLabels: Record<Stage, string> = {
  planned: 'В плане', working: 'В работе', review: 'На приёмке', accepted: 'Принята',
};
const stageTones: Record<Stage, Tone> = {
  planned: 'slate', working: 'green', review: 'amber', accepted: 'green',
};
const horizonLabels: Record<Horizon, string> = {
  now: 'Сейчас', next: 'Дальше', later: 'Отложено',
};
const kanbanLabels: Record<KanbanStatus, string> = {
  planned: 'В планах', working: 'В работе', review: 'На проверке', done: 'Готово',
};
const kanbanDots: Record<KanbanStatus, string> = {
  planned: palette.dim, working: '#4dacf6', review: '#ffb900', done: '#54d9a2',
};
const launchLabels: Record<LaunchStage, string> = {
  draft: 'Черновик', ready: 'Готов к выпуску', released: 'Выпущен',
};
const verdictLabels: Record<Verdict, string> = {
  unknown: 'Нет данных', passed: 'Подтверждён', failed: 'Не выполнен',
};
const verdictTones: Record<Verdict, Tone> = { unknown: 'amber', passed: 'green', failed: 'rose' };
const navigation: ReadonlyArray<{ route: Route; label: string; short: string; glyph: string }> = [
  { route: 'process', label: 'Карта процесса', short: 'Процесс', glyph: 'process' },
  { route: 'overview', label: 'Обзор недели', short: 'Обзор', glyph: 'grid' },
  { route: 'roadmap', label: 'Роадмап', short: 'Роадмап', glyph: 'roadmap' },
  { route: 'tasks', label: 'Задачи агентов', short: 'Задачи', glyph: 'tasks' },
  { route: 'decisions', label: 'Решения', short: 'Решения', glyph: 'decision' },
  { route: 'launch', label: 'Запуски', short: 'Запуски', glyph: 'launch' },
  { route: 'settings', label: 'Настройки', short: 'Настройки', glyph: 'settings' },
];

function style(target: HTMLElement, properties: Style) {
  for (const [key, value] of Object.entries(properties)) target.style.setProperty(key, value);
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K, properties: Style = {}, ...children: Child[]
): HTMLElementTagNameMap[K] {
  const target = document.createElement(tag);
  style(target, { 'box-sizing': 'border-box', ...properties });
  target.append(...children.filter((child): child is Node | string => child !== null && child !== false));
  return target;
}

function flex(properties: Style, ...children: Child[]) {
  return element('div', { display: 'flex', 'min-width': '0', ...properties }, ...children);
}

function stack(gap: number, ...children: Child[]) {
  return flex({ 'flex-direction': 'column', gap: `${gap}px` }, ...children);
}

function text(value: string, properties: Style = {}) {
  return element('p', {
    margin: '0', color: palette.text, 'font-size': '14px', 'line-height': '1.55',
    'overflow-wrap': 'anywhere', ...properties,
  }, value);
}

function muted(value: string, properties: Style = {}) {
  return text(value, { color: palette.muted, ...properties });
}

function eyebrow(value: string, color = palette.muted) {
  return text(value, {
    color, 'font-size': '11px', 'font-weight': '750', 'letter-spacing': '0.085em', 'text-transform': 'uppercase',
  });
}

function heading(tag: 'h1' | 'h2' | 'h3', value: string, properties: Style = {}) {
  return element(tag, {
    margin: '0', color: palette.text, 'font-size': tag === 'h1' ? '36px' : tag === 'h2' ? '20px' : '16px',
    'font-weight': '720', 'line-height': '1.22', 'letter-spacing': tag === 'h1' ? '-0.045em' : '-0.02em',
    'overflow-wrap': 'anywhere', ...properties,
  }, value);
}

function icon(name: string, color = 'currentColor') {
  const box = element('span', { display: 'inline-grid', position: 'relative', width: '16px', height: '16px', color, flex: '0 0 16px' });
  box.setAttribute('aria-hidden', 'true');
  const piece = (properties: Style) => element('span', { position: 'absolute', ...properties });
  if (name === 'process') {
    box.append(piece({ top: '7px', left: '3px', width: '10px', height: '1.5px', background: color, transform: 'rotate(-24deg)' }));
    for (const [left, top] of [['0px', '9px'], ['6px', '5px'], ['12px', '1px']]) {
      box.append(piece({ top, left, width: '4px', height: '4px', 'border-radius': '1px', background: color }));
    }
  } else if (name === 'grid') {
    for (const top of ['1px', '9px']) {
      for (const left of ['1px', '9px']) {
        box.append(piece({ top, left, width: '6px', height: '6px', 'border-radius': '1px', background: color }));
      }
    }
  } else if (name === 'roadmap') {
    for (const [top, left, width] of [['2px', '2px', '9px'], ['7px', '5px', '9px'], ['12px', '2px', '7px']]) {
      box.append(piece({ top, left, width, height: '2px', 'border-radius': '2px', background: color }));
    }
  } else if (name === 'tasks') {
    box.append(piece({ inset: '2px', border: `1.5px solid ${color}`, 'border-radius': '3px' }),
      piece({ top: '6px', left: '5px', width: '6px', height: '4px', 'border-left': `1.5px solid ${color}`,
        'border-bottom': `1.5px solid ${color}`, transform: 'rotate(-44deg)' }));
  } else if (name === 'decision') {
    box.append(piece({ inset: '3px', border: `1.5px solid ${color}`, 'border-radius': '2px', transform: 'rotate(45deg)' }),
      piece({ inset: '7px', 'border-radius': '100%', background: color }));
  } else if (name === 'launch') {
    box.append(piece({ top: '2px', left: '5px', width: '8px', height: '8px', 'border-top': `1.5px solid ${color}`, 'border-right': `1.5px solid ${color}` }),
      piece({ top: '8px', left: '1px', width: '14px', height: '1.5px', background: color, transform: 'rotate(-45deg)' }));
  } else {
    box.append(piece({ inset: '2px', border: `1.5px solid ${color}`, 'border-radius': '50%' }),
      piece({ inset: '6px', border: `1.5px solid ${color}`, 'border-radius': '50%' }));
  }
  return box;
}

function pill(value: string, tone: Tone = 'slate', dot = false) {
  const [background, color] = tones[tone];
  return element('span', {
    display: 'inline-flex', 'align-items': 'center', 'align-self': 'flex-start', gap: '6px',
    padding: '4px 8px', 'border-radius': '6px', background, color,
    'font-size': '11px', 'line-height': '1.3', 'font-weight': '700', 'white-space': 'nowrap', 'justify-self': 'start',
  }, dot && element('span', { width: '5px', height: '5px', 'border-radius': '100%', background: color }), value);
}

function button(
  value: string, action: () => void, variant: 'primary' | 'secondary' | 'quiet' = 'secondary',
  key?: string, disabled = false,
) {
  const backgrounds = { primary: palette.accent, secondary: palette.panel, quiet: 'transparent' };
  const hover = { primary: palette.accentHover, secondary: palette.raised, quiet: palette.raised };
  const target = element('button', {
    display: 'inline-flex', 'align-items': 'center', 'justify-content': 'center', gap: '7px', 'flex-shrink': '0',
    'font-family': 'inherit', 'font-size': '13px', 'font-weight': '700', 'line-height': '1.35',
    'min-height': '36px', padding: variant === 'quiet' ? '7px 8px' : '8px 13px',
    'border-radius': '8px', border: `1px solid ${variant === 'secondary' ? palette.border : 'transparent'}`,
    color: variant === 'primary' ? '#fff' : palette.accentText, background: backgrounds[variant],
    cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? '0.52' : '1', 'text-align': 'center',
  }, value);
  target.type = 'button';
  target.disabled = disabled;
  if (key) target.dataset.action = key;
  target.addEventListener('click', action);
  target.addEventListener('pointerenter', () => { if (!disabled) target.style.background = hover[variant]; });
  target.addEventListener('pointerleave', () => { target.style.background = backgrounds[variant]; });
  return target;
}

function panel(...children: Child[]) {
  return element('section', {
    padding: '20px', background: palette.panel, border: `1px solid ${palette.border}`, 'border-radius': '13px',
    'min-width': '0',
  }, ...children);
}

function titleRow(title: string, action?: HTMLElement) {
  return flex({ 'align-items': 'center', 'justify-content': 'space-between', 'flex-wrap': 'wrap', gap: '5px 10px', 'margin-bottom': '14px' },
    heading('h2', title), action ?? null);
}

function meta(label: string, value: string) {
  return stack(3, eyebrow(label), text(value || 'Нет данных', { 'white-space': 'pre-wrap', 'font-weight': '580' }));
}

function line() {
  return element('hr', { border: '0', background: palette.border, height: '1px', margin: '0' });
}

function empty(message: string) {
  return muted(message, { padding: '14px 0' });
}

function options<T extends string>(labels: Record<T, string>) {
  return Object.entries(labels) as Array<[T, string]>;
}

function elInput(field: Field): HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement {
  const input = field.options
    ? element('select', {}, ...field.options.map(([value, label]) => {
      const option = element('option', {}, label);
      option.value = value;
      return option;
    }))
    : field.kind === 'textarea'
      ? element('textarea', { resize: 'vertical', 'min-height': '76px' })
      : element('input');
  if (input instanceof HTMLInputElement) {
    input.type = field.kind === 'number' ? 'number' : 'text';
    if (field.min !== undefined) input.min = String(field.min);
    if (field.max !== undefined) input.max = String(field.max);
  }
  input.value = String(field.value ?? '');
  input.name = field.key;
  input.required = field.required ?? false;
  style(input, {
    width: '100%', border: `1px solid ${palette.fieldBorder}`, 'border-radius': '8px',
    padding: '9px 10px', background: palette.field, color: palette.text, font: 'inherit', 'font-size': '14px',
  });
  return input;
}

export function mount(root: HTMLElement, sdk?: WorkspaceSdk): void {
  let workspace = createDemoWorkspace();
  let weeklyMarkup = weeklyOverview;
  let current: Route = 'process';
  let selectedTask = 'task-output';
  let selectedLaunch = '';
  let selectedBoard = workspace.boards[0]?.id ?? '';
  let selectedProcessInitiative = '';
  let selectedProcessNode = '';
  let journeyAppearance: 'light' | 'dark' = 'dark';
  let disposeProcessMap: (() => void) | undefined;
  let notice = '';
  let editorDialog: HTMLDialogElement | null = null;
  let sequence = 0;
  let layout = '';
  const secretary = connectSecretaryChat(
    sdk,
    () => ({ workspace, weeklyMarkup }),
    () => ({
      screen: current, boardId: currentBoard()?.id ?? '', initiativeId: selectedProcessInitiative,
    }),
  );

  const nextId = (kind: string) => `local-${kind}-${++sequence}`;
  const initiativeById = (id: string) => workspace.initiatives.find((item) => item.id === id);
  const focusInitiative = () => workspace.initiatives.find((item) => item.horizon === 'now');
  const workingCount = () => workspace.tasks.filter((task) => task.stage === 'working').length;
  const reviewMinutes = () => workspace.tasks.reduce((sum, task) => sum + task.reviewMinutes, 0);
  const getLayout = () => {
    const width = root.clientWidth;
    if (width < 630) return 'narrow';
    if (width < 865) return 'medium';
    return width < 1020 ? 'compact' : 'wide';
  };
  const isWide = () => layout === 'wide';

  async function openSecretary() {
    try {
      await secretary.open();
      notify('После ответа откройте кабинет и нажмите «Забрать правки».');
    } catch (failure) {
      notify(failure instanceof Error ? failure.message : 'Не удалось открыть чат секретаря.');
    }
  }

  async function reviewSecretaryChanges() {
    try {
      const proposal = await secretary.readProposal();
      if (!proposal) {
        notify('В последнем завершённом ответе секретаря пока нет готовых правок.');
        return;
      }
      const descriptions = element('ul', { margin: '0', 'padding-left': '19px' },
        ...proposal.next.descriptions.map(description => element('li', {
          'margin-bottom': '5px', 'overflow-wrap': 'anywhere',
        }, description)));
      const report = proposal.previewReport ? element('details', {},
        element('summary', { cursor: 'pointer', color: palette.accentText }, 'Предпросмотр обзора недели'),
        renderWeeklyOverview(proposal.next.weeklyMarkup, 520)) : null;
      editor('Правки секретаря', [], () => {
        if (!proposal.isCurrent()) return 'Кабинет изменился. Запросите правки заново.';
        workspace = proposal.next.workspace;
        weeklyMarkup = proposal.next.weeklyMarkup;
      }, proposal.reply, 'Применить', stack(12, descriptions, report));
    } catch (failure) {
      notify(failure instanceof Error ? failure.message : 'Не удалось получить правки секретаря.');
    }
  }

  function navigate(route: Route) {
    current = route;
    notice = '';
    root.scrollTop = 0;
    render();
  }

  function notify(value: string) {
    notice = value;
    render();
  }

  function editor(
    title: string, fields: Field[], save: (values: Record<string, string>) => string | void,
    description = '', actionLabel = 'Сохранить', preview?: HTMLElement,
  ) {
    if (editorDialog) return;
    const dialog = element('dialog', {
      padding: '0', width: 'min(560px, calc(100vw - 28px))', 'max-height': 'calc(100vh - 32px)',
      overflow: 'auto', border: `1px solid ${palette.border}`, 'border-radius': '15px',
      background: palette.panel, color: palette.text, 'box-shadow': '0 20px 70px #000a',
    });
    editorDialog = dialog;
    dialog.dataset.editor = 'workspace';
    dialog.setAttribute('aria-label', title);
    const inputs = fields.map((field) => {
      const input = elInput(field);
      const label = element('label', { display: 'grid', gap: '5px', 'font-size': '13px', 'font-weight': '650' },
        field.label, input, field.hint ? muted(field.hint, { 'font-size': '12px', 'font-weight': '400' }) : null);
      return { field, input, label };
    });
    const error = text('', { color: palette.roseText, 'font-size': '13px' });
    error.setAttribute('role', 'alert');
    const close = () => {
      dialog.close();
      editorDialog = null;
      dialog.remove();
    };
    const commit = () => {
      const values: Record<string, string> = {};
      for (const { field, input } of inputs) {
        const value = input.value.trim();
        if ((field.required && !value) || !input.checkValidity()) {
          error.textContent = `Проверьте поле «${field.label}».`;
          input.focus();
          return;
        }
        values[field.key] = value;
      }
      const issue = save(values);
      if (issue) {
        error.textContent = issue;
        return;
      }
      close();
      notify('Изменения сохранены на время открытого окна.');
    };
    dialog.addEventListener('close', () => { if (editorDialog === dialog) close(); });
    dialog.append(element('div', { padding: '24px' },
      stack(14, heading('h2', title), description ? muted(description) : null, preview ?? null,
        ...inputs.map(({ label }) => label), error,
        flex({ 'justify-content': 'flex-end', gap: '8px' }, button('Отмена', close),
          button(actionLabel, commit, 'primary', 'save')))));
    root.append(dialog);
    dialog.showModal();
    inputs[0]?.input.focus();
  }

  function pageHeader(title: string, description: string, action?: HTMLElement) {
    return flex({
      'justify-content': 'space-between', 'align-items': 'flex-end', gap: '14px',
      'margin-bottom': '17px', 'flex-wrap': 'wrap',
    }, stack(6, heading('h1', title, { 'font-size': layout === 'narrow' ? '26px' : '32px' }),
      muted(description, { 'font-size': '14px' })),
    flex({ 'align-items': 'center', gap: '9px', 'flex-wrap': 'wrap' },
      workspace.demo ? pill('Демо-данные', 'slate') : null, action ?? null));
  }

  function bottomTabs() {
    const bar = element('nav', {
      position: 'fixed', bottom: layout === 'narrow' ? '9px' : '15px',
      left: '50%', transform: 'translateX(-50%)', 'z-index': '2',
      width: 'min(605px, calc(100% - 18px))', padding: '5px', gap: '3px',
      display: 'grid', 'grid-template-columns': `repeat(${navigation.length}, minmax(0, 1fr))`,
      background: palette.dock, 'backdrop-filter': 'blur(18px)',
      border: `1px solid ${palette.fieldBorder}`, 'border-radius': '18px',
      'box-shadow': '0 8px 30px #0009, inset 0 1px 0 #ffffff08',
    });
    bar.setAttribute('aria-label', 'Разделы кабинета');
    bar.dataset.navPlacement = 'bottom';
    for (const item of navigation) {
      const active = current === item.route;
      const target = element('button', {
        display: 'grid', 'justify-items': 'center', 'align-content': 'center', gap: '3px',
        'min-width': '0', 'min-height': '46px', padding: '4px 1px', border: '0',
        'border-radius': '12px', background: active ? palette.selected : 'transparent',
        color: active ? palette.text : palette.muted, cursor: 'pointer',
        font: 'inherit', 'font-size': layout === 'narrow' ? '9px' : '11px',
        'font-weight': active ? '700' : '570', 'white-space': 'nowrap',
      }, icon(item.glyph), item.short);
      target.type = 'button';
      target.dataset.nav = item.route;
      target.title = item.label;
      target.setAttribute('aria-label', item.label);
      if (active) target.setAttribute('aria-current', 'page');
      if (!active) {
        target.addEventListener('pointerenter', () => { target.style.background = palette.raised; });
        target.addEventListener('pointerleave', () => { target.style.background = 'transparent'; });
      }
      target.addEventListener('click', (event) => {
        navigate(item.route);
        if (event.detail === 0) root.querySelector<HTMLButtonElement>(`[data-nav="${item.route}"]`)?.focus();
      });
      bar.append(target);
    }
    return bar;
  }

  function twoColumns(...children: Child[]) {
    return element('div', {
      display: 'grid', gap: '16px', 'align-items': 'start',
      'grid-template-columns': isWide() || layout === 'compact' ? 'minmax(0, 1.5fr) minmax(0, 1fr)' : 'minmax(0, 1fr)',
    }, ...children);
  }

  function overview() {
    return renderWeeklyOverview(weeklyMarkup, root.clientWidth);
  }

  function currentBoard() {
    return workspace.boards.find((board) => board.id === selectedBoard) ?? workspace.boards[0];
  }

  function selectBoard(id: string) {
    selectedBoard = id;
    notice = '';
    render();
  }

  function boardSelector(board: RoadmapBoard) {
    const selector = element('nav', {
      display: 'flex', gap: '3px', padding: '3px', 'border-radius': '10px',
      'max-width': '100%', 'overflow-x': 'auto', background: palette.panel, border: `1px solid ${palette.border}`,
    });
    selector.setAttribute('aria-label', 'Доски роадмапа');
    for (const item of workspace.boards) {
      const active = item.id === board.id;
      const control = button(item.title, () => selectBoard(item.id), 'quiet', `board-${item.id}`);
      style(control, {
        'min-height': '30px', padding: '5px 12px', color: active ? palette.text : palette.muted,
        'white-space': 'nowrap', 'max-width': '190px', display: 'block', overflow: 'hidden',
        'text-overflow': 'ellipsis', background: active ? palette.selected : 'transparent',
        'box-shadow': active ? '0 1px 3px #0005' : 'none',
      });
      control.title = item.title;
      control.setAttribute('aria-pressed', String(active));
      if (active) {
        control.addEventListener('pointerenter', () => { control.style.background = palette.selected; });
        control.addEventListener('pointerleave', () => { control.style.background = palette.selected; });
      }
      selector.append(control);
    }
    return selector;
  }

  function journeyAction(label: string, glyph: string, run: () => void, outlined = false) {
    const picture = glyph.length > 1 ? icon(glyph) : element('span', { 'font-size': '19px', 'line-height': '1' }, glyph);
    picture.setAttribute('aria-hidden', 'true');
    const control = element('button', {
      display: 'inline-grid', 'place-items': 'center', width: '39px', height: '39px', 'flex-shrink': '0',
      border: outlined ? '1px solid var(--journey-border)' : '1px solid transparent',
      'border-radius': '50%', background: outlined ? 'transparent' : 'var(--journey-control)',
      color: 'var(--journey-ink)', cursor: 'pointer', padding: '0', font: 'inherit',
    }, picture);
    control.type = 'button';
    control.title = label;
    control.setAttribute('aria-label', label);
    control.addEventListener('pointerenter', () => {
      if (control.getAttribute('aria-pressed') !== 'true') control.style.background = 'var(--journey-selected)';
    });
    control.addEventListener('pointerleave', () => {
      control.style.background = control.getAttribute('aria-pressed') === 'true'
        ? 'var(--journey-active)' : outlined ? 'transparent' : 'var(--journey-control)';
    });
    control.addEventListener('click', run);
    return control;
  }

  function journeyFrame(body: HTMLElement, status: HTMLElement | null) {
    const dark = journeyAppearance === 'dark';
    const theme: Style = dark ? {
      background: 'linear-gradient(153deg, #101114 2%, #171920 44%, #222b3c 100%)',
      '--journey-ink': '#f4f4f6', '--journey-muted': '#b9bdc9', '--journey-border': '#ffffff22',
      '--journey-surface': '#31394a78', '--journey-stage': '#292e3a', '--journey-detail': '#21252f',
      '--journey-roster': '#1c202a', '--journey-control': '#ffffff13', '--journey-selected': '#3b465c',
      '--journey-active': '#edf0f7', '--journey-active-text': '#202331',
      '--journey-link': '#adc9ff', '--journey-outcome-border': '#ffffff22', '--journey-ring-track': '#454c60',
    } : {
      background: 'linear-gradient(153deg, #d9d9d8 2%, #d4d7dc 42%, #b9c6df 100%)',
      '--journey-ink': '#141518', '--journey-muted': '#626674', '--journey-border': '#6570852d',
      '--journey-surface': '#f4f6fb60', '--journey-stage': '#f7f8fad9', '--journey-detail': '#f7f8fb',
      '--journey-roster': '#d7d9de', '--journey-control': '#f6f6f685', '--journey-selected': '#e7ebf6',
      '--journey-active': '#08090b', '--journey-active-text': '#fff',
    };
    const brand = flex({ 'align-items': 'center', gap: '7px', 'flex-shrink': '0' },
      icon('grid'), element('span', { 'font-size': '20px', 'font-weight': '750', 'letter-spacing': '-0.05em' }, 'HoH'));
    brand.setAttribute('aria-label', 'HoH');
    const menu = element('nav', {
      display: 'flex', 'justify-content': 'center', 'min-width': '0', 'max-width': '100%',
      overflow: 'auto', gap: '4px', 'flex-wrap': 'wrap', 'align-items': 'center',
    });
    menu.setAttribute('aria-label', 'Вкладки кабинета');
    const byRoute = new Map(navigation.map((item) => [item.route, item]));
    const routeOrder: Route[] = ['overview', 'roadmap', 'tasks', 'launch', 'process', 'decisions', 'settings'];
    for (const route of routeOrder) {
      const item = byRoute.get(route);
      if (!item) continue;
      const active = route === current;
      const control = element('button', {
        padding: '7px 13px', 'min-height': '39px', 'border-radius': '30px', border: '0',
        background: active ? 'var(--journey-active)' : 'transparent',
        color: active ? 'var(--journey-active-text)' : 'var(--journey-ink)',
        font: 'inherit', 'font-size': '11px', 'font-weight': active ? '670' : '550',
        cursor: 'pointer', 'white-space': 'nowrap',
      }, item.short);
      control.type = 'button';
      control.dataset.nav = route;
      if (active) control.setAttribute('aria-current', 'page');
      control.addEventListener('click', () => navigate(route));
      menu.append(control);
    }
    const profile = element('button', {
      border: '0', background: 'transparent', padding: '0', width: '39px', height: '39px', cursor: 'pointer',
    }, journeyAvatar('Основатель', 2, 39));
    profile.type = 'button';
    profile.setAttribute('aria-label', 'Настройки кабинета');
    profile.addEventListener('click', () => navigate('settings'));
    const secretaryGlyph = element('span', { 'font-size': '15px', 'line-height': '1' }, '✦');
    secretaryGlyph.setAttribute('aria-hidden', 'true');
    const secretaryButton = element('button', {
      display: 'inline-flex', 'align-items': 'center', gap: '5px', border: '1px solid var(--journey-border)',
      color: 'var(--journey-ink)', background: 'var(--journey-control)',
      'border-radius': '22px', font: 'inherit', 'font-size': '11px', 'font-weight': '650',
      'min-height': '35px', padding: '6px 10px', cursor: 'pointer',
    }, secretaryGlyph, 'Секретарь');
    secretaryButton.type = 'button';
    secretaryButton.dataset.action = 'secretary';
    secretaryButton.title = 'Данные кабинета добавятся к сообщению, которое вы отправите в чате HoH.';
    secretaryButton.addEventListener('click', () => { void openSecretary(); });
    const proposals = secretary.hasContext() ? button('Забрать правки', () => { void reviewSecretaryChanges(); },
      'quiet', 'secretary-proposal') : null;
    if (proposals) style(proposals, { color: 'var(--journey-ink)', 'font-size': '11px' });
    const tools = flex({ 'align-items': 'center', gap: '4px', 'flex-wrap': 'wrap', 'justify-content': 'flex-end' },
      secretaryButton, proposals,
      journeyAction('Выбрать инициативу', '⌕', () => root.querySelector<HTMLSelectElement>('[data-process-initiative]')?.focus()),
      journeyAction('Задачи агентов', 'tasks', () => navigate('tasks')),
      journeyAction('Очередь решений', 'decision', () => navigate('decisions')),
      profile);
    const header = element('header', {
      display: 'grid', 'grid-template-columns': isWide() ? 'minmax(100px, 0.8fr) auto minmax(160px, 0.8fr)' : 'auto minmax(0, 1fr)',
      'align-items': 'center', gap: '11px', padding: '9px 0 12px',
    }, brand, ...(isWide() ? [menu, tools] : [tools, menu]));
    if (!isWide()) menu.style.gridColumn = '1 / -1';

    const rail = element('nav', {
      display: 'flex', 'flex-direction': 'column', 'align-items': 'center', gap: '4px', 'min-width': '0',
      'min-height': '560px', 'padding-bottom': '10px',
    },
    journeyAction('Обзор недели', '‹', () => navigate('overview')),
    journeyAction('Карта связей', 'process', () => root.querySelector<HTMLElement>('[data-process-graph]')?.scrollIntoView({ block: 'nearest' })),
    journeyAction('Запуски', 'launch', () => navigate('launch')),
    journeyAction('Решения', 'decision', () => navigate('decisions')),
    journeyAction('Новая задача', '+', () => editTask(undefined, selectedProcessInitiative)),
    journeyAction('Настройки', 'settings', () => navigate('settings')),
    journeyAction('Роадмап', 'roadmap', () => navigate('roadmap')),
    journeyAction('Выбрать доску', 'grid', () => root.querySelector<HTMLSelectElement>('[data-process-board]')?.focus()),
    journeyAction('Материалы по инициативе', '⌄', () => root.querySelector<HTMLElement>('[data-process-summary]')?.scrollIntoView({ block: 'start' })),
    journeyAction('Разбор задач', 'tasks', () => navigate('tasks')));
    rail.setAttribute('aria-label', 'Быстрые действия');
    const appearance = flex({ 'flex-direction': 'column', gap: '4px', 'margin-top': 'auto' });
    for (const [value, label, glyph] of [
      ['dark', 'Тёмная тема', '☾'], ['light', 'Светлая тема', '☼'],
    ] as const) {
      const selected = value === journeyAppearance;
      const control = journeyAction(label, glyph, () => { journeyAppearance = value; render(); }, true);
      control.setAttribute('aria-pressed', String(selected));
      if (selected) style(control, { background: 'var(--journey-active)', color: 'var(--journey-active-text)' });
      appearance.append(control);
    }
    rail.append(appearance);

    const content = element('section', { 'min-width': '0' },
      heading('h1', 'Рабочие процессы', { color: 'var(--journey-ink)', 'font-size': '26px', 'margin': '2px 0 12px 16px' }),
      status, body);
    const frame = element('div', {
      ...theme, 'min-height': '100%', color: 'var(--journey-ink)', 'color-scheme': journeyAppearance,
      padding: layout === 'narrow' ? '10px 9px 22px' : '8px 20px 26px',
    }, element('div', { 'max-width': '1130px', margin: '0 auto' }, header, element('div', {
      display: 'grid', 'grid-template-columns': '42px minmax(0, 1fr)', gap: '9px',
    }, rail, content)));
    frame.dataset.screen = current;
    return frame;
  }

  function process() {
    const board = currentBoard();
    if (!board) return empty('Создайте доску в роадмапе.');
    const candidates = workspace.initiatives.filter((item) => item.boardId === board.id);
    const withWork = new Set([...workspace.tasks, ...workspace.decisions, ...workspace.launches].map((item) => item.initiativeId));
    const initiative = candidates.find((item) => item.id === selectedProcessInitiative)
      ?? candidates.find((item) => item.horizon === 'now')
      ?? candidates.find((item) => withWork.has(item.id))
      ?? candidates[0];

    const selectionStyle: Style = {
      width: '100%', 'min-width': '0', color: 'var(--journey-ink)', background: 'transparent',
      appearance: 'none', padding: '3px 15px 3px 0', border: '0', font: 'inherit',
      cursor: 'pointer', 'text-overflow': 'ellipsis',
    };
    const boardInput = element('select', { ...selectionStyle, 'font-size': '10px', color: 'var(--journey-muted)' },
      ...workspace.boards.map((item) => {
        const option = element('option', {}, item.title);
        option.value = item.id;
        return option;
      }));
    boardInput.value = board.id;
    boardInput.setAttribute('aria-label', 'Доска');
    boardInput.dataset.processBoard = 'true';
    boardInput.addEventListener('change', () => {
      selectBoard(boardInput.value);
      root.querySelector<HTMLSelectElement>('[data-process-board]')?.focus();
    });

    if (!initiative) {
      return element('div', {
        display: 'grid', gap: '12px', padding: '18px 24px', 'border-radius': '24px', background: 'var(--journey-surface)',
      }, boardInput, text('На этой доске пока нет инициатив.', { color: 'var(--journey-muted)' }),
      journeyAction('Создать инициативу', '+', () => editInitiative(), true));
    }
    selectedProcessInitiative = initiative.id;
    const selection = element('select', { ...selectionStyle, 'font-size': '13px', 'font-weight': '650' },
      ...candidates.map((item) => {
        const option = element('option', {}, item.title);
        option.value = item.id;
        return option;
      }));
    selection.value = initiative.id;
    selection.dataset.processInitiative = 'true';
    selection.setAttribute('aria-label', 'Инициатива');
    selection.title = initiative.title;
    selection.addEventListener('change', () => {
      selectedProcessInitiative = selection.value;
      selectedProcessNode = '';
      render();
      root.querySelector<HTMLSelectElement>('[data-process-initiative]')?.focus();
    });
    const controls = element('div', {
      display: 'grid', 'min-width': '0', 'align-content': 'center', height: '76px', 'max-width': '251px',
    }, element('div', { display: 'grid', position: 'relative', 'min-width': '0' }, selection,
      element('span', { position: 'absolute', right: '1px', top: '2px', 'pointer-events': 'none', 'font-size': '11px' }, '⌄')),
    element('div', { display: 'grid', position: 'relative', 'min-width': '0', width: 'fit-content' }, boardInput,
      element('span', { position: 'absolute', right: '1px', top: '0', 'pointer-events': 'none', 'font-size': '10px' }, '⌄')));
    const onNewTask = () => editTask(undefined, initiative.id);
    const onOverview = () => navigate('overview');
    const onLaunches = () => navigate('launch');
    const onOpenTask = (id: string) => { selectedTask = id; navigate('tasks'); };
    const actions = flex({ 'justify-content': 'flex-end', 'align-items': 'center', gap: '4px', height: '78px' },
      journeyAction('Добавить задачу', '+', onNewTask, true),
      journeyAction('Открыть недельный обзор', 'launch', onOverview, true),
      journeyAction('План запусков', 'tasks', onLaunches, true));
    const map = renderProcessMap({
      workspace, initiative, selectedId: selectedProcessNode, controls, actions,
      shortcuts: [
        { label: 'План задач', run: () => navigate('tasks') },
        { label: 'Недельный обзор', run: onOverview },
        { label: 'Роадмап', run: () => navigate('roadmap') },
        { label: 'Запуски', run: onLaunches },
        { label: 'Решения', run: () => navigate('decisions') },
      ],
      onSelect: (id) => { selectedProcessNode = id; },
      onOpen: (item) => {
        switch (item.kind) {
          case 'initiative': editInitiative(item.value); break;
          case 'task': onOpenTask(item.value.id); break;
          case 'decision': editChoice(item.value); break;
          case 'launch': selectedLaunch = item.value.id; onLaunches(); break;
        }
      },
    });
    const summary = renderProcessSummary({ tasks: workspace.tasks, initiative, onOpenTask, onNewTask, onOverview, onLaunches });
    disposeProcessMap = map.dispose;
    return stack(6, map.element, summary);
  }

  function roadmap() {
    const board = currentBoard();
    if (!board) {
      return element('div', {}, pageHeader('Роадмап', 'Создайте первую доску.',
        button('+ Доска', () => editBoard(), 'primary', 'add-board')));
    }
    const columns = element('div', {
      display: 'grid', 'grid-template-columns': 'repeat(4, minmax(166px, 1fr))',
      gap: '10px', 'align-items': 'stretch', 'overflow-x': 'auto', padding: '2px 0 8px',
    }, ...options(kanbanLabels).map(([status, title]) => kanbanColumn(board, status, title)));
    columns.dataset.kanban = board.id;

    return element('div', {},
      pageHeader('Роадмап', 'Доски инициатив по направлениям.',
        button('+ Карточка', () => editInitiative(undefined, 'next'), 'primary', 'add-initiative')),
      flex({ 'align-items': 'center', gap: '8px', 'flex-wrap': 'wrap', 'margin-bottom': '14px' },
        boardSelector(board), button('+ Доска', () => editBoard(), 'secondary', 'add-board')),
      flex({ 'justify-content': 'space-between', 'align-items': 'center', gap: '10px', 'margin-bottom': '9px' },
        board.description ? muted(board.description, { 'font-size': '12px' }) : null,
        button('Настроить доску', () => editBoard(board), 'quiet', 'edit-board')),
      columns);
  }

  function kanbanColumn(board: RoadmapBoard, status: KanbanStatus, title: string) {
    const items = workspace.initiatives.filter((item) => item.boardId === board.id && item.kanbanStatus === status);
    const add = button('+', () => editInitiative(undefined, 'next', status), 'quiet', `add-${status}`);
    add.setAttribute('aria-label', `Добавить карточку в «${title}»`);
    style(add, { 'min-height': '29px', padding: '4px 8px', 'font-weight': '700', 'font-size': '15px' });
    const column = element('section', {
      'min-width': '0', 'min-height': '240px', padding: '9px', 'border-radius': '13px',
      background: palette.panel, border: `1px solid ${palette.border}`,
    }, stack(8,
      flex({ 'align-items': 'center', 'justify-content': 'space-between', gap: '3px', padding: '0 2px' },
        flex({ 'align-items': 'center', gap: '6px' },
          element('span', { width: '7px', height: '7px', 'flex-shrink': '0', 'border-radius': '50%', background: kanbanDots[status] }),
          heading('h2', title, { 'font-size': '12px', 'letter-spacing': '0', 'white-space': 'nowrap' }),
          text(String(items.length), { color: palette.muted, 'font-size': '11px' })),
        add),
      items.length ? stack(8, ...items.map(initiativeCard))
        : muted('Нет карточек', { 'font-size': '12px', padding: '5px 4px' })));
    column.dataset.column = status;
    return column;
  }

  function initiativeCard(item: Initiative) {
    const source = item.source
      ? muted(item.source, { overflow: 'hidden', 'text-overflow': 'ellipsis', 'white-space': 'nowrap', 'font-size': '11px' })
      : null;
    if (source) source.title = item.source;
    const hint = item.milestone || item.revisit || item.metric;
    const open = button('Открыть', () => editInitiative(item), 'quiet', `open-${item.id}`);
    const move = button('Переместить', () => moveInitiative(item), 'quiet', `move-${item.id}`);
    for (const control of [open, move]) style(control, {
      'min-height': '28px', padding: '4px 2px', 'font-size': '11px', 'font-weight': '650',
    });
    const card = element('article', {
      display: 'grid', 'grid-template-columns': 'minmax(0, 1fr)', gap: '6px', background: palette.raised,
      padding: '11px', 'min-width': '0', border: `1px solid ${palette.border}`, 'border-radius': '10px',
    }, heading('h3', item.title, { 'font-size': '13px' }),
    item.problem ? muted(item.problem, { 'font-size': '12px', 'line-height': '1.4' }) : null,
    hint ? text(hint, { 'font-size': '11px', 'font-weight': '640', color: palette.slateText }) : null,
    source, line(),
    flex({ 'justify-content': 'space-between', 'align-items': 'center', gap: '4px', 'flex-wrap': 'wrap' },
      open, move));
    card.dataset.initiative = item.id;
    return card;
  }

  function editBoard(board?: RoadmapBoard) {
    editor(board ? 'Настроить доску' : 'Новая доска', [
      { key: 'title', label: 'Название', value: board?.title, required: true },
      { key: 'description', label: 'Описание', value: board?.description },
    ], (data) => {
      const duplicate = workspace.boards.some((entry) => entry.id !== board?.id
        && entry.title.toLocaleLowerCase('ru') === data.title.toLocaleLowerCase('ru'));
      if (duplicate) return 'Доска с таким названием уже есть.';
      const updated: RoadmapBoard = { id: board?.id ?? nextId('board'), title: data.title, description: data.description };
      if (board) Object.assign(board, updated);
      else workspace.boards.push(updated);
      selectedBoard = updated.id;
    });
  }

  function moveInitiative(item: Initiative) {
    editor('Переместить карточку', [
      { key: 'boardId', label: 'Доска', value: item.boardId, options: workspace.boards.map((board) => [board.id, board.title]) },
      { key: 'kanbanStatus', label: 'Колонка', value: item.kanbanStatus, options: options(kanbanLabels) },
    ], (data) => {
      item.boardId = data.boardId;
      item.kanbanStatus = data.kanbanStatus as KanbanStatus;
      selectedBoard = item.boardId;
    }, item.title, 'Переместить');
  }

  function editInitiative(item?: Initiative, horizon: Horizon = 'next', status: KanbanStatus = 'planned') {
    const board = currentBoard();
    if (!board) { editBoard(); return; }
    editor(item ? 'Инициатива' : 'Новая карточка', [
      { key: 'title', label: 'Название', value: item?.title, required: true },
      { key: 'boardId', label: 'Доска', value: item?.boardId ?? board.id, options: workspace.boards.map((entry) => [entry.id, entry.title]) },
      { key: 'kanbanStatus', label: 'Колонка', value: item?.kanbanStatus ?? status, options: options(kanbanLabels) },
      { key: 'horizon', label: 'Продуктовый приоритет', value: item?.horizon ?? horizon, options: options(horizonLabels) },
      { key: 'audience', label: 'Аудитория', value: item?.audience },
      { key: 'problem', label: 'Проблема', value: item?.problem, kind: 'textarea' },
      { key: 'source', label: 'Ссылка или исходный сигнал', value: item?.source },
      { key: 'metric', label: 'Показатель результата', value: item?.metric },
      { key: 'baseline', label: 'Исходное значение', value: item?.baseline },
      { key: 'target', label: 'Цель', value: item?.target },
      { key: 'milestone', label: 'Ближайшая веха', value: item?.milestone },
      { key: 'rationale', label: 'Причина приоритета', value: item?.rationale },
      { key: 'revisit', label: 'Условие пересмотра', value: item?.revisit },
    ], (data) => {
      const nextHorizon = data.horizon as Horizon;
      const active = workspace.initiatives.filter((entry) => entry.horizon === 'now' && entry.id !== item?.id).length;
      if (nextHorizon === 'now' && item?.horizon !== 'now' && active >= workspace.settings.activeLimit) {
        return 'Лимит активных инициатив достигнут. Измените приоритет другой инициативы или лимит в настройках.';
      }
      const updated: Initiative = {
        id: item?.id ?? nextId('initiative'), title: data.title, horizon: nextHorizon, audience: data.audience,
        boardId: data.boardId, kanbanStatus: data.kanbanStatus as KanbanStatus,
        problem: data.problem, source: data.source, metric: data.metric, baseline: data.baseline,
        target: data.target, milestone: data.milestone, rationale: data.rationale, revisit: data.revisit,
      };
      if (item) Object.assign(item, updated);
      else workspace.initiatives.push(updated);
      selectedBoard = updated.boardId;
    });
  }

  function tasks() {
    const item = workspace.tasks.find((task) => task.id === selectedTask) ?? workspace.tasks[0];
    return element('div', {},
      pageHeader('Задачи агентов', 'Задание, результат работы и подтверждение каждого критерия.',
        button('+ Новая задача', () => editTask(), 'primary', 'add-task')),
      element('div', {
        display: 'grid', 'grid-template-columns': layout === 'narrow' ? 'minmax(0, 1fr)' : 'minmax(205px, 0.72fr) minmax(0, 1.65fr)',
        gap: '16px', 'align-items': 'start',
      },
      panel(titleRow('Все задачи'), workspace.tasks.length
        ? stack(8, ...workspace.tasks.map((task) => taskPicker(task, task.id === item?.id)))
        : empty('Задач пока нет.')),
      item ? taskDetail(item) : panel(titleRow('Карточка задачи'), empty('Выберите задачу для просмотра.'))));
  }

  function taskPicker(item: Task, active: boolean) {
    const target = element('button', {
      width: '100%', padding: '11px', display: 'grid', gap: '7px', 'text-align': 'left',
      'border-radius': '8px', background: active ? palette.selected : palette.quiet,
      border: `1px solid ${active ? palette.selectedBorder : palette.border}`, cursor: 'pointer', font: 'inherit',
    },
    flex({ 'justify-content': 'space-between', 'align-items': 'center', gap: '5px', 'flex-wrap': 'wrap' },
      item.blocker ? pill('Блокер', 'rose') : pill(stageLabels[item.stage], stageTones[item.stage]),
      muted(item.agent || 'Без агента', { 'font-size': '11px' })),
    text(item.title, { 'line-height': '1.35', 'font-weight': '690', 'font-size': '13px' }));
    target.type = 'button';
    target.dataset.task = item.id;
    target.setAttribute('aria-pressed', String(active));
    target.addEventListener('click', () => { selectedTask = item.id; notice = ''; render(); });
    return target;
  }

  function criterionHasProof(task: Task, check: Criterion) {
    return check.verdict === 'passed' && Boolean(check.evidence.trim())
      && Boolean((check.environment ?? task.environment).trim());
  }

  function hasProof(task: Task) {
    return task.criteria.length > 0 && task.criteria.every((check) => criterionHasProof(task, check));
  }

  function taskDetail(item: Task) {
    const ok = item.criteria.filter((check) => criterionHasProof(item, check)).length;
    const parent = initiativeById(item.initiativeId);
    const detail = panel(
      stack(16,
        flex({ 'align-items': 'flex-start', 'justify-content': 'space-between', 'flex-wrap': 'wrap', gap: '10px' },
          stack(6, pill(stageLabels[item.stage], stageTones[item.stage], true),
            heading('h2', item.title, { 'font-size': '23px' }), muted(parent?.title ?? 'Без инициативы', { 'font-size': '12px' })),
          button('Редактировать', () => editTask(item), 'secondary', 'edit-task')),
        element('div', {
          display: 'grid', 'grid-template-columns': 'repeat(auto-fit, minmax(135px, 1fr))', gap: '12px',
          background: palette.raised, padding: '12px', 'border-radius': '8px',
        }, meta('Агент', item.agent), meta('Сессия', item.session), meta('Среда', item.environment)),
        item.context ? meta('Задание', item.context) : null,
        item.blocker ? meta('Блокер', item.blocker) : null,
        line(),
        flex({ 'justify-content': 'space-between', 'align-items': 'center', gap: '10px', 'flex-wrap': 'wrap' },
          heading('h3', 'Критерии приёмки'), pill(`${ok} из ${item.criteria.length} подтверждено`, ok === item.criteria.length && ok > 0 ? 'green' : 'amber')),
        item.criteria.length ? stack(8, ...item.criteria.map((check, index) => criterionRow(item, check, index))) : empty('Добавьте критерии, чтобы принять задачу.'),
        item.handoff ? meta('Отчёт агента', item.handoff) : null,
        item.reviewMinutes ? muted(`Время на приёмку: ${item.reviewMinutes} мин`, { 'font-size': '12px' }) : null,
        item.stage === 'review' && !hasProof(item)
          ? text('Для приёмки нужны среда и подтверждение каждого критерия.', { color: palette.amberText, 'font-size': '12px' }) : null,
        flex({ 'justify-content': 'space-between', gap: '8px', 'flex-wrap': 'wrap' },
          button('Открыть задание', () => showBrief(item), 'secondary', 'show-brief'),
          stageAction(item))));
    detail.dataset.taskDetail = item.id;
    return detail;
  }

  function stageAction(item: Task) {
    const next: Partial<Record<Stage, [Stage, string, string]>> = {
      planned: ['working', 'Взять в работу', 'start-task'],
      working: ['review', 'Передать на приёмку', 'review-task'],
      review: ['accepted', 'Принять задачу', 'accept-task'],
    };
    const action = next[item.stage];
    if (!action) return null;
    const [stage, label, key] = action;
    return button(label, () => {
      if (stage === 'working' && workingCount() >= workspace.settings.agentLimit) {
        notify('Лимит параллельных задач достигнут. Сначала завершите одну из задач в работе.');
        return;
      }
      if (stage === 'accepted' && !hasProof(item)) return;
      item.stage = stage;
      notify(stage === 'accepted' ? 'Задача принята.' : `Статус изменён · ${stageLabels[stage]}.`);
    }, 'primary', key, stage === 'accepted' && !hasProof(item));
  }

  function criterionRow(item: Task, check: Criterion, index: number) {
    return element('article', {
      display: 'grid', gap: '6px', padding: '10px 12px', background: palette.quiet,
      border: `1px solid ${palette.border}`, 'border-radius': '8px',
    },
    flex({ 'justify-content': 'space-between', 'align-items': 'flex-start', gap: '7px', 'flex-wrap': 'wrap' },
      text(check.title, { 'font-weight': '650', 'font-size': '13px' }),
      pill(verdictLabels[check.verdict], verdictTones[check.verdict], true)),
    check.evidence ? muted(check.evidence, { 'font-size': '12px', 'white-space': 'pre-wrap' }) : null,
    check.environment && check.environment !== item.environment ? muted(`Среда · ${check.environment}`, { 'font-size': '11px' }) : null,
    item.stage !== 'accepted' ? flex({ 'justify-content': 'flex-start' },
      button('Записать проверку', () => recordCheck(item, index), 'quiet', `record-check-${index}`)) : null);
  }

  function recordCheck(item: Task, index: number) {
    const check = item.criteria[index];
    editor('Результат проверки', [
      { key: 'verdict', label: 'Статус критерия', value: check.verdict, options: options(verdictLabels) },
      { key: 'evidence', label: 'Доказательство', value: check.evidence, kind: 'textarea',
        hint: 'Результат прогона, шаги воспроизведения или ссылка на отчёт.' },
      { key: 'environment', label: 'Среда проверки', value: check.environment ?? item.environment },
      { key: 'minutes', label: 'Минут на приёмку всего', value: item.reviewMinutes, kind: 'number', min: 0, max: 9999, required: true },
    ], (data) => {
      const verdict = data.verdict as Verdict;
      if (verdict !== 'unknown' && (!data.evidence || !data.environment)) return 'Укажите доказательство и среду проверки.';
      check.verdict = verdict;
      check.evidence = data.evidence;
      check.environment = data.environment;
      if (!item.environment) item.environment = data.environment;
      item.reviewMinutes = Number(data.minutes);
    }, check.title);
  }

  function editTask(item?: Task, preferredInitiativeId?: string) {
    if (!workspace.initiatives.length) {
      editInitiative(undefined, 'now');
      return;
    }
    editor(item ? 'Редактировать задачу' : 'Новая задача', [
      { key: 'title', label: 'Название', value: item?.title, required: true },
      { key: 'initiativeId', label: 'Инициатива', value: item?.initiativeId ?? preferredInitiativeId ?? focusInitiative()?.id ?? workspace.initiatives[0].id,
        options: workspace.initiatives.map((entry) => [entry.id, entry.title]) },
      { key: 'agent', label: 'Агент', value: item?.agent },
      { key: 'stage', label: 'Статус', value: item?.stage ?? 'planned', options: options(stageLabels) },
      { key: 'context', label: 'Контекст и границы задачи', value: item?.context, kind: 'textarea' },
      { key: 'blocker', label: 'Блокирующая зависимость или решение', value: item?.blocker },
      { key: 'criteria', label: 'Критерии приёмки', value: item?.criteria.map((check) => check.title).join('\n'),
        kind: 'textarea', hint: 'Один критерий на строку. Для нового или изменённого критерия потребуется новая проверка.' },
      { key: 'session', label: 'Ссылка или ID сессии', value: item?.session },
      { key: 'environment', label: 'Среда проверки', value: item?.environment },
      { key: 'handoff', label: 'Отчёт агента и следующий шаг', value: item?.handoff, kind: 'textarea' },
    ], (data) => {
      const stage = data.stage as Stage;
      if (stage === 'working' && item?.stage !== 'working' && workingCount() >= workspace.settings.agentLimit) {
        return 'Лимит задач в работе достигнут. Оставьте задачу в плане или освободите место.';
      }
      const unchangedScope = item?.title === data.title && item.initiativeId === data.initiativeId && item.context === data.context;
      const prior = new Map(unchangedScope ? item.criteria.map((check) => [check.title, check]) : []);
      const titles = [...new Set(data.criteria.split('\n').map((title) => title.trim()).filter(Boolean))];
      const criteria = titles.map((title): Criterion => ({ ...(prior.get(title) ?? { title, verdict: 'unknown', evidence: '' }) }));
      const updated: Task = {
        id: item?.id ?? nextId('task'), initiativeId: data.initiativeId, title: data.title, agent: data.agent,
        stage, context: data.context, session: data.session, environment: data.environment, handoff: data.handoff,
        reviewMinutes: item?.reviewMinutes ?? 0, criteria, blocker: data.blocker,
      };
      if (stage === 'accepted' && !hasProof(updated)) {
        return 'Приёмка требует подтверждения всех критериев и указания среды. Сохраните задачу на приёмке.';
      }
      if (item) Object.assign(item, updated);
      else workspace.tasks.push(updated);
      current = 'tasks';
      selectedTask = updated.id;
      root.scrollTop = 0;
    });
  }

  function showBrief(item: Task) {
    if (editorDialog) return;
    const parent = initiativeById(item.initiativeId);
    const brief = [
      item.title,
      parent ? `Инициатива: ${parent.title}` : '',
      item.context ? `Контекст: ${item.context}` : '',
      item.blocker ? `Блокер: ${item.blocker}` : '',
      item.criteria.length ? `Критерии приёмки:\n${item.criteria.map((check) => `• ${check.title}`).join('\n')}` : '',
      'Верни ссылку на изменение, среду и фактические результаты проверок, ограничения и следующий шаг.',
    ].filter(Boolean).join('\n\n');
    const dialog = element('dialog', {
      width: 'min(560px, calc(100vw - 28px))', padding: '22px', 'border-radius': '14px', border: `1px solid ${palette.border}`,
      background: palette.panel, color: palette.text,
    });
    editorDialog = dialog;
    dialog.setAttribute('aria-label', 'Задание для агента');
    const preview = element('textarea', {
      width: '100%', 'min-height': '200px', resize: 'vertical', padding: '10px', color: palette.text,
      border: `1px solid ${palette.fieldBorder}`, 'border-radius': '8px', background: palette.field, font: 'inherit', 'font-size': '13px',
    });
    preview.value = brief;
    preview.readOnly = true;
    preview.setAttribute('aria-label', 'Текст задания');
    function close() {
      dialog.close();
      dialog.remove();
      editorDialog = null;
    }
    dialog.addEventListener('close', () => { if (editorDialog === dialog) close(); });
    dialog.append(stack(12, heading('h2', 'Задание для агента'), preview,
      flex({ 'justify-content': 'flex-end' }, button('Закрыть', close))));
    root.append(dialog);
    dialog.showModal();
  }

  function decisions() {
    return element('div', {},
      pageHeader('Очередь решений', 'Варианты, рекомендация агента и выбор основателя.',
        button('+ Решение', () => editDecision(), 'primary', 'add-decision')),
      element('div', {
        display: 'grid', 'grid-template-columns': isWide() ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)',
        gap: '14px', 'align-items': 'start',
      }, ...(workspace.decisions.length ? workspace.decisions.map(decisionCard)
        : [panel(empty('Открытых решений нет. Добавьте вопрос, когда без вашего выбора работа остановится.'))])));
  }

  function decisionCard(item: Decision) {
    return panel(stack(12,
      flex({ 'justify-content': 'space-between', 'align-items': 'flex-start', gap: '8px' },
        stack(5, heading('h2', item.title), muted(initiativeById(item.initiativeId)?.title ?? 'Без инициативы', { 'font-size': '12px' })),
        pill(item.choice ? 'Решено' : 'Ждёт выбора', item.choice ? 'green' : 'amber', true)),
      meta('Почему сейчас', item.reason),
      element('div', {
        display: 'grid', 'grid-template-columns': 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px',
      }, ...[['Вариант А', item.optionA], ['Вариант Б', item.optionB]].map(([label, value]) =>
        element('div', { padding: '10px', 'border-radius': '8px', border: `1px solid ${palette.border}` }, meta(label, value)))),
      item.recommendation ? element('div', { padding: '11px', 'border-radius': '8px', background: palette.accentSurface },
        meta('Рекомендация', item.recommendation)) : null,
      item.choice ? meta('Выбор', item.choice) : null,
      item.note ? meta('Причина и следующий шаг', item.note) : null,
      flex({ 'justify-content': 'space-between', gap: '8px', 'flex-wrap': 'wrap' },
        button('Редактировать', () => editDecision(item), 'secondary', `edit-${item.id}`),
        button(item.choice ? 'Изменить выбор' : 'Принять решение', () => editChoice(item), 'primary', 'choose-decision'))));
  }

  function editDecision(item?: Decision) {
    if (!workspace.initiatives.length) {
      editInitiative(undefined, 'now');
      return;
    }
    editor(item ? 'Редактировать решение' : 'Новое решение', [
      { key: 'title', label: 'Вопрос', value: item?.title, required: true },
      { key: 'initiativeId', label: 'Инициатива', value: item?.initiativeId ?? focusInitiative()?.id ?? workspace.initiatives[0].id,
        options: workspace.initiatives.map((entry) => [entry.id, entry.title]) },
      { key: 'reason', label: 'Почему нужно решить сейчас', value: item?.reason, kind: 'textarea', required: true },
      { key: 'optionA', label: 'Вариант А и последствия', value: item?.optionA, kind: 'textarea', required: true },
      { key: 'optionB', label: 'Вариант Б и последствия', value: item?.optionB, kind: 'textarea', required: true },
      { key: 'recommendation', label: 'Рекомендация и основания', value: item?.recommendation, kind: 'textarea' },
    ], (data) => {
      const updated: Decision = {
        id: item?.id ?? nextId('decision'), title: data.title, initiativeId: data.initiativeId, reason: data.reason,
        optionA: data.optionA, optionB: data.optionB, recommendation: data.recommendation,
        choice: item?.choice ?? '', note: item?.note ?? '',
      };
      if (item) Object.assign(item, updated);
      else workspace.decisions.push(updated);
    });
  }

  function editChoice(item: Decision) {
    editor('Решение основателя', [
      { key: 'choice', label: 'Выбор', value: item.choice === item.optionB ? 'b' : item.choice === item.optionA ? 'a' : '',
        options: [['', 'Выберите вариант'], ['a', item.optionA], ['b', item.optionB]], required: true },
      { key: 'note', label: 'Причина и следующий шаг', kind: 'textarea', value: item.note },
    ], (data) => {
      item.choice = data.choice === 'a' ? item.optionA : item.optionB;
      item.note = data.note;
    }, item.title, 'Записать выбор');
  }

  function measureDate(value: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('ru-RU', {
      day: 'numeric', month: 'long', timeZone: 'UTC',
    }).format(date);
  }

  function launches() {
    const item = workspace.launches.find((launch) => launch.id === selectedLaunch) ?? workspace.launches[0];
    return element('div', {},
      pageHeader('Запуски', 'От обещания пользователю до замера после выпуска.',
        button('+ Запланировать запуск', () => editLaunch(), 'primary', 'add-launch')),
      element('div', {
        display: 'grid', 'grid-template-columns': layout === 'narrow' ? 'minmax(0, 1fr)' : 'minmax(205px, 0.72fr) minmax(0, 1.65fr)',
        gap: '16px', 'align-items': 'start',
      },
      panel(titleRow('Календарь'), workspace.launches.length ? stack(8, ...workspace.launches.map((launch) => {
        const active = item?.id === launch.id;
        const card = element('button', {
          display: 'grid', width: '100%', gap: '6px', padding: '11px', 'border-radius': '8px', 'text-align': 'left',
          background: active ? palette.selected : palette.quiet,
          border: `1px solid ${active ? palette.selectedBorder : palette.border}`, cursor: 'pointer', font: 'inherit',
        },
        pill(launchLabels[launch.stage], launch.stage === 'released' ? 'green' : 'amber'),
        text(launch.title, { 'font-weight': '660', 'line-height': '1.35' }),
        muted(launch.measureOn ? `Замер · ${measureDate(launch.measureOn)}` : 'Дата замера не задана', { 'font-size': '11px' }));
        card.type = 'button';
        card.dataset.launch = launch.id;
        card.setAttribute('aria-pressed', String(active));
        card.addEventListener('click', () => { selectedLaunch = launch.id; notice = ''; render(); });
        return card;
      })) : empty('Запуски появятся после планирования.')),
      item ? launchDetail(item) : panel(titleRow('Карточка запуска'), empty('Выберите запуск для просмотра.'))));
  }

  function launchDetail(item: Launch) {
    const detail = panel(stack(14,
      flex({ 'justify-content': 'space-between', 'align-items': 'flex-start', gap: '8px', 'flex-wrap': 'wrap' },
        stack(6, pill(launchLabels[item.stage], item.stage === 'released' ? 'green' : 'amber', true),
          heading('h2', item.title, { 'font-size': '22px' }), muted(initiativeById(item.initiativeId)?.title ?? 'Без инициативы', { 'font-size': '12px' })),
        button('Редактировать', () => editLaunch(item), 'secondary', 'edit-launch')),
      element('div', {
        display: 'grid', 'grid-template-columns': 'repeat(auto-fit, minmax(145px, 1fr))', gap: '10px',
        background: palette.raised, padding: '12px', 'border-radius': '8px',
      }, meta('Аудитория', item.audience), meta('Канал', item.channel), meta('Дата замера', measureDate(item.measureOn))),
      meta('Что получает пользователь', item.promise),
      item.readiness ? meta('Условие готовности', item.readiness) : null,
      line(),
      element('div', { padding: '12px', background: palette.quiet, 'border-radius': '8px' }, meta('Черновик анонса', item.announcement)),
      meta('Фактический отклик', item.outcome),
      flex({ 'justify-content': 'flex-end' }, button('Записать результат', () => editOutcome(item), 'primary', 'record-outcome'))));
    detail.dataset.launchDetail = item.id;
    return detail;
  }

  function editLaunch(item?: Launch) {
    if (!workspace.initiatives.length) {
      editInitiative(undefined, 'now');
      return;
    }
    editor(item ? 'Редактировать запуск' : 'Новый запуск', [
      { key: 'title', label: 'Название', value: item?.title, required: true },
      { key: 'initiativeId', label: 'Инициатива', value: item?.initiativeId ?? focusInitiative()?.id ?? workspace.initiatives[0].id,
        options: workspace.initiatives.map((entry) => [entry.id, entry.title]) },
      { key: 'stage', label: 'Статус', value: item?.stage ?? 'draft', options: options(launchLabels) },
      { key: 'audience', label: 'Аудитория', value: item?.audience },
      { key: 'channel', label: 'Канал', value: item?.channel },
      { key: 'measureOn', label: 'Дата замера', value: item?.measureOn, hint: 'Например, 2026-12-01.' },
      { key: 'promise', label: 'Польза для аудитории', value: item?.promise, kind: 'textarea' },
      { key: 'readiness', label: 'Условие готовности', value: item?.readiness, kind: 'textarea' },
      { key: 'announcement', label: 'Черновик анонса', value: item?.announcement, kind: 'textarea' },
    ], (data) => {
      const updated: Launch = {
        id: item?.id ?? nextId('launch'), title: data.title, initiativeId: data.initiativeId, stage: data.stage as LaunchStage,
        audience: data.audience, channel: data.channel, measureOn: data.measureOn, promise: data.promise,
        announcement: data.announcement, readiness: data.readiness, outcome: item?.outcome ?? '',
      };
      if (item) Object.assign(item, updated);
      else workspace.launches.push(updated);
      selectedLaunch = updated.id;
    });
  }

  function editOutcome(item: Launch) {
    editor('Результат запуска', [
      { key: 'stage', label: 'Статус выпуска', value: item.stage, options: options(launchLabels) },
      { key: 'outcome', label: 'Фактический отклик или результат замера', value: item.outcome, kind: 'textarea',
        hint: 'Укажите, что реально наблюдалось и когда. Пустое поле означает, что замера пока нет.' },
    ], (data) => {
      item.stage = data.stage as LaunchStage;
      item.outcome = data.outcome;
    }, item.title);
  }

  function editSettings(settings: Settings) {
    editor('Настройки обзора', [
      { key: 'period', label: 'Период', value: settings.period, required: true },
      { key: 'reviewDay', label: 'День разбора', value: settings.reviewDay,
        options: ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'].map((day) => [day, day]) },
      { key: 'activeLimit', label: 'Лимит активных инициатив', value: settings.activeLimit, kind: 'number', min: 1, max: 10, required: true },
      { key: 'agentLimit', label: 'Лимит параллельных задач', value: settings.agentLimit, kind: 'number', min: 1, max: 30, required: true },
      { key: 'weeklyMinutes', label: 'Минут автора на неделю', value: settings.weeklyMinutes, kind: 'number', min: 1, max: 10080, required: true },
      { key: 'reviewPolicy', label: 'Правила приёмки', value: settings.reviewPolicy, kind: 'textarea',
        hint: 'Дополнительные проектные требования к доказательствам и проверкам.' },
    ], (data) => {
      workspace.settings = {
        period: data.period, reviewDay: data.reviewDay, activeLimit: Number(data.activeLimit),
        agentLimit: Number(data.agentLimit), weeklyMinutes: Number(data.weeklyMinutes), reviewPolicy: data.reviewPolicy,
      };
    });
  }

  function settingsView() {
    const settings = workspace.settings;
    return element('div', {},
      pageHeader('Настройки', 'Параметры обзора и приёмки в текущем окне.',
        button('Изменить настройки', () => editSettings(settings), 'primary', 'edit-settings')),
      twoColumns(
        panel(stack(13, heading('h2', 'Недельный ритм'),
          meta('Период', settings.period), meta('День разбора', settings.reviewDay),
          meta('Бюджет автора', `${settings.weeklyMinutes} мин · Приёмка ${reviewMinutes()} мин`),
          meta('Активные инициативы', `${workspace.initiatives.filter((item) => item.horizon === 'now').length} из ${settings.activeLimit}`),
          meta('Задачи в работе', `${workingCount()} из ${settings.agentLimit}`),
          meta('Правила приёмки', settings.reviewPolicy))),
        panel(stack(12, heading('h2', 'Данные кабинета'),
          muted('Изменения живут до закрытия окна. При следующем открытии загрузятся исходные доски из сборки.'),
          workspace.demo ? button('Начать с пустого кабинета', resetDemo, 'secondary', 'reset-demo') : null,
          line(), heading('h3', 'Правила для агента'),
          muted('Агент может обновить отчёт в weekly-overview.html и исходные доски в roadmaps.json. После правок нужна пересборка пакета.')))));
  }

  function resetDemo() {
    editor('Начать с пустого кабинета', [], () => {
      workspace = createEmptyWorkspace();
      weeklyMarkup = weeklyOverview;
      selectedTask = '';
      selectedLaunch = '';
      selectedBoard = workspace.boards[0]?.id ?? '';
      selectedProcessInitiative = '';
      selectedProcessNode = '';
      current = 'process';
      root.scrollTop = 0;
    }, 'Демонстрационные записи и сделанные в окне правки будут удалены.', 'Очистить данные');
  }

  const pages: Record<Route, () => HTMLElement> = {
    process, overview, roadmap, tasks, decisions, launch: launches, settings: settingsView,
  };

  function render() {
    if (editorDialog) return;
    disposeProcessMap?.();
    disposeProcessMap = undefined;
    layout = getLayout();
    const status = notice ? text(notice, {
      padding: '8px 11px', 'margin-bottom': '14px', background: palette.quiet,
      'border-radius': '7px', 'font-size': '12px', color: palette.accentText,
    }) : null;
    status?.setAttribute('role', 'status');
    if (current === 'process') {
      if (status) style(status, { background: 'var(--journey-stage)', color: 'var(--journey-ink)' });
      root.replaceChildren(journeyFrame(process(), status));
      return;
    }
    const content = element('div', {
      width: '100%', 'min-width': '0', margin: '0 auto', 'max-width': '1180px',
      padding: isWide() ? '26px 30px 93px' : layout === 'narrow' ? '15px 13px 90px' : '20px 24px 91px',
    }, status, pages[current]());
    content.dataset.screen = current;
    root.replaceChildren(content, bottomTabs());
  }

  root.setAttribute('lang', 'ru');
  style(root, {
    position: 'fixed', inset: '0', overflow: 'auto', background: palette.canvas, color: palette.text,
    'font-family': '-apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", sans-serif', 'font-size': '14px',
    'line-height': '1.45', 'color-scheme': 'dark', 'scrollbar-gutter': 'stable', 'accent-color': palette.accent,
    '--cabinet-text': palette.text, '--cabinet-muted': palette.muted, '--cabinet-dim': palette.dim,
    '--cabinet-accent-text': palette.accentText, '--cabinet-border': palette.border, '--cabinet-panel': palette.panel,
    '--cabinet-raised': palette.raised, '--cabinet-quiet': palette.quiet, '--cabinet-amber-text': palette.amberText,
  });
  render();
  new ResizeObserver(() => { if (getLayout() !== layout || current === 'overview') render(); }).observe(root);
}
