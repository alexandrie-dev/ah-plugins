import type { Initiative, Stage, Task } from './workspace.js';

interface SummaryOptions {
  tasks: Task[];
  initiative: Initiative;
  onOpenTask: (id: string) => void;
  onNewTask: () => void;
  onOverview: () => void;
  onLaunches: () => void;
}

type Style = Record<string, string>;

const ink = 'var(--journey-ink, #101216)';
const muted = 'var(--journey-muted, #636675)';
const line = 'var(--journey-border, #6b748229)';
const tableColumns = '14px minmax(100px, 1.5fr) minmax(72px, 0.9fr) minmax(44px, 0.65fr) minmax(57px, 0.8fr)';

const stages: Record<Stage, { label: string; background: string; color: string }> = {
  planned: { label: 'Запланировано', background: '#aebbd26b', color: '#354268' },
  working: { label: 'В работе', background: '#d98689a8', color: '#4a252c' },
  review: { label: 'На приёмке', background: '#dfbd77a8', color: '#4a3716' },
  accepted: { label: 'Принято', background: '#91a9d8b8', color: '#263961' },
};

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K, styles: Style, ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const result = document.createElement(tag);
  result.style.setProperty('box-sizing', 'border-box');
  for (const [name, value] of Object.entries(styles)) result.style.setProperty(name, value);
  result.append(...children);
  return result;
}

function action(symbol: string, label: string, callback: () => void) {
  const button = element('button', {
    width: '39px', height: '39px', display: 'grid', 'place-items': 'center', padding: '0',
    border: `1px solid ${line}`, 'border-radius': '50%', background: 'transparent',
    color: ink, cursor: 'pointer', 'font-family': 'inherit', 'font-size': '18px',
  }, symbol);
  button.type = 'button';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.addEventListener('click', callback);
  return button;
}

function panel(title: string, options: SummaryOptions, body: HTMLElement) {
  return element('section', {
    display: 'grid', 'align-content': 'start', gap: '13px', 'min-width': '0',
    background: 'var(--journey-surface, #eef2fb65)', 'border-radius': '28px', padding: '16px clamp(15px, 2.6vw, 30px) 23px',
  }, element('header', {
    display: 'flex', 'align-items': 'center', 'justify-content': 'space-between', gap: '7px 12px', 'flex-wrap': 'wrap',
  }, element('h3', {
    margin: '0', 'font-size': '14px', color: ink, 'font-weight': '700', 'letter-spacing': '-0.02em',
  }, title), element('div', { display: 'flex', gap: '5px' },
    action('+', 'Новая задача', options.onNewTask),
    action('↥', 'Открыть обзор', options.onOverview),
    action('▦', 'Открыть запуски', options.onLaunches))), body);
}

function taskTable(tasks: Task[], onOpenTask: (id: string) => void) {
  const table = element('div', { display: 'grid', 'min-width': '330px' });
  const heading = element('div', {
    display: 'grid', 'align-items': 'center', 'grid-template-columns': tableColumns, gap: '8px',
    padding: '5px 0 10px', color: muted, 'font-size': '9px', 'border-bottom': `1px solid ${line}`,
  }, ...['', 'Задача', 'Статус', 'Агент', 'Сессия'].map((label) => element('span', {}, label)));
  table.append(heading);

  for (const task of tasks) {
    const stage = stages[task.stage];
    const agent = task.agent || '—';
    const session = task.session || '—';
    const glyph = element('span', { color: muted, 'font-size': '16px', 'line-height': '1' }, '☆');
    glyph.setAttribute('aria-hidden', 'true');
    const row = element('button', {
      display: 'grid', 'align-items': 'center', 'grid-template-columns': tableColumns, gap: '8px', width: '100%',
      padding: '8px 0', 'text-align': 'start', background: 'transparent', border: '0', 'border-bottom': `1px solid ${line}`,
      color: ink, cursor: 'pointer', font: 'inherit', 'font-size': '10px', 'line-height': '1.35',
    }, glyph, element('span', { 'font-weight': '650', 'overflow-wrap': 'anywhere' }, task.title),
    element('span', {
      'justify-self': 'start', background: stage.background, color: stage.color,
      padding: '3px 7px', 'border-radius': '20px', 'font-size': '9px', 'font-weight': '650',
    }, stage.label), element('span', { 'overflow-wrap': 'anywhere' }, agent),
    element('span', { 'overflow-wrap': 'anywhere' }, session));
    row.type = 'button';
    row.dataset.processSummaryTask = task.id;
    row.addEventListener('click', () => onOpenTask(task.id));
    table.append(row);
  }

  if (!tasks.length) {
    table.append(element('p', { color: muted, 'font-size': '11px', margin: '12px 0' }, 'Задач пока нет'));
  }

  return element('div', { overflow: 'auto', 'min-width': '0' }, table);
}

function donut(label: string, count: number, total: number, color: string, badgeColor: string) {
  const percent = total ? count / total * 100 : 0;
  const ring = element('div', {
    position: 'relative', width: 'min(100%, 182px)', 'aspect-ratio': '1', 'justify-self': 'center',
  }, element('div', {
    position: 'absolute', inset: '0', 'border-radius': '50%',
    background: `conic-gradient(from -35deg, ${color} 0% ${percent}%, var(--journey-ring-track, #c5ccda) ${percent}% 100%)`,
    'mask-image': 'radial-gradient(circle, transparent 0 52%, #000 53%)',
  }), element('span', {
    position: 'absolute', left: '17%', top: '6%', transform: 'translate(-50%, -50%)',
    display: 'grid', 'place-items': 'center', 'min-width': '33px', height: '33px', padding: '0 4px',
    background: badgeColor, color: '#101216', 'border-radius': '50%', 'font-size': '12px', 'font-weight': '650',
  }, `${count}`), element('span', {
    position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)',
    color: ink, 'font-size': '10px', 'font-weight': '650', 'text-align': 'center',
  }, label));
  ring.setAttribute('role', 'img');
  ring.setAttribute('aria-label', `${label}: ${count} из ${total}`);
  return ring;
}

export function renderProcessSummary(options: SummaryOptions): HTMLElement {
  const tasks = options.tasks.filter((task) => task.initiativeId === options.initiative.id);
  const accepted = tasks.filter((task) => task.stage === 'accepted').length;
  const working = tasks.filter((task) => task.stage === 'working').length;
  const charts = element('div', {
    display: 'grid', 'grid-template-columns': 'repeat(2, minmax(0, 1fr))', gap: '10px', padding: '17px 2px 2px',
  }, donut('Принято', accepted, tasks.length, '#8da6d7', '#d2ddf4'),
  donut('В работе', working, tasks.length, '#d66c76', '#edc9d2'));
  const summary = element('div', {
    display: 'grid', 'grid-template-columns': 'repeat(auto-fit, minmax(min(100%, 365px), 1fr))',
    gap: '7px', 'align-items': 'stretch', 'min-width': '0',
  }, panel('Материалы по инициативе', options, taskTable(tasks, options.onOpenTask)),
  panel('Ход работы', options, charts));
  summary.dataset.processSummary = 'true';
  return summary;
}
