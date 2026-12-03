import styles from './dashboard-theme.css';

type Fields = Record<string, unknown>;

const listLimit = 6;
const numberFormat = new Intl.NumberFormat('ru-RU', { maximumSignificantDigits: 7 });
const entities: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
};

function escape(value: string) {
  return value.replace(/[&<>"']/g, character => entities[character]);
}

function invalid(label: string): never {
  throw new Error(`Проверьте данные дашборда «${label}».`);
}

function record(value: unknown, label: string): Fields {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) invalid(label);
  return value as Fields;
}

function text(value: unknown, label: string, limit = 200): string {
  if (typeof value !== 'string' || !value.trim() || value.length > limit) invalid(label);
  return value.trim();
}

function optionalText(value: unknown, label: string, limit?: number): string | undefined {
  return value === undefined ? undefined : text(value, label, limit);
}

function number(value: unknown, label: string, min = -1e12, max = 1e12): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) invalid(label);
  return value;
}

function rows<T>(value: unknown, label: string, limit: number, read: (fields: Fields) => T): T[] {
  if (!Array.isArray(value) || !value.length || value.length > limit) invalid(label);
  return value.map(item => read(record(item, label)));
}

function detail(item: Fields) {
  return { label: text(item.label, 'Подпись'), detail: optionalText(item.detail, 'Пояснение', 600) };
}

function section<T>(value: unknown, label: string, read: (fields: Fields) => T) {
  if (value === undefined) return undefined;
  const fields = record(value, label);
  return { title: text(fields.title, 'Заголовок раздела'), items: rows(fields.items, label, listLimit, read) };
}

function readDashboard(data: unknown) {
  const fields = record(data, 'Содержание');
  const metrics = fields.metrics === undefined ? [] : rows(fields.metrics, 'Показатели', 4, item => {
    const trend = item.trend;
    if (trend !== undefined && trend !== 'up' && trend !== 'down' && trend !== 'flat') invalid('Динамика');
    return {
      label: text(item.label, 'Показатель', 120),
      value: text(item.value, 'Значение', 120),
      delta: optionalText(item.delta, 'Изменение показателя', 120),
      trend,
      progress: item.progress === undefined ? undefined : number(item.progress, 'Прогресс', 0, 100),
    };
  });
  let trend;
  if (fields.trend !== undefined) {
    const chart = record(fields.trend, 'График');
    trend = {
      title: text(chart.title, 'Название графика'),
      value: optionalText(chart.value, 'Итог графика', 120),
      detail: optionalText(chart.detail, 'Пояснение к графику', 300),
      unit: optionalText(chart.unit, 'Единица измерения', 24),
      points: rows(chart.points, 'Точки графика', 12, item => ({
        label: text(item.label, 'Подпись точки', 60), value: number(item.value, 'Значение точки'),
      })),
    };
  }
  const companion = section(fields.companion, 'Контекст', item => ({
    label: text(item.label, 'Подпись'), value: text(item.value, 'Значение', 120),
  }));
  const breakdown = section(fields.breakdown, 'Сравнение', item => ({
    label: text(item.label, 'Подпись'), value: number(item.value, 'Значение', 0),
    display: optionalText(item.display, 'Отображаемое значение', 120),
  }));
  const goals = section(fields.goals, 'Цели', item => ({
    label: text(item.label, 'Цель'), progress: number(item.progress, 'Прогресс', 0, 100),
  }));
  const notes = section(fields.notes, 'Заметки', detail);
  const updates = fields.updates === undefined ? [] : rows(fields.updates, 'Изменения', 4, detail);
  if (!metrics.length && !trend && !companion && !breakdown && !goals && !notes && !updates.length) invalid('Содержание');
  return {
    subtitle: optionalText(fields.subtitle, 'Подзаголовок', 300),
    period: optionalText(fields.period, 'Период', 100),
    metrics, trend, companion, breakdown, goals, notes, updates,
  };
}

type Dashboard = ReturnType<typeof readDashboard>;

function icon(symbol: string) {
  return `<span class="icon" aria-hidden="true">${symbol}</span>`;
}

function progress(value: number, label: string) {
  return `<progress max="100" value="${value}" aria-label="${escape(label)}">${numberFormat.format(value)}%</progress>`;
}

function metric(item: Dashboard['metrics'][number], index: number) {
  const symbols = ['◫', '◎', '▥', '⊙'];
  const direction = item.trend === 'up' ? '↗ ' : item.trend === 'down' ? '↘ ' : '';
  return `<div class="panel metric${index === 0 ? ' metric-featured' : ''}">
    ${icon(symbols[index])}<div class="metric-copy"><dt>${escape(item.label)}</dt>
    <dd><strong>${escape(item.value)}</strong>
    ${item.delta ? `<span class="delta ${item.trend ?? 'flat'}">${direction}${escape(item.delta)}</span>` : ''}
    ${item.progress === undefined ? '' : progress(item.progress, item.label)}</dd></div>
  </div>`;
}

function chartScale(min: number, max: number) {
  const span = max - min;
  const absolute = Math.max(Math.abs(min), Math.abs(max));
  const padding = span > 1e-9 ? Math.max(0, (absolute * 1e-12 - span) / 2) : Math.max(absolute * .15, 1);
  const bottom = min >= 0 ? Math.max(0, min - padding) : min - padding;
  const top = max + padding;
  const target = (top - bottom) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const multiples = [1, 2, 2.5, 5, 10];
  const multiplier = multiples.find(value => value >= target / magnitude) ?? 10;
  const step = magnitude * multiplier;
  const first = Math.floor(bottom / step);
  const last = Math.max(first + 1, Math.ceil(top / step));
  const ticks = Array.from({ length: last - first + 1 }, (_, index) => (last - index) * step);
  return { low: first * step, high: last * step, ticks };
}

function trendChart(chart: NonNullable<Dashboard['trend']>) {
  const { points } = chart;
  const min = Math.min(...points.map(point => point.value));
  const max = Math.max(...points.map(point => point.value));
  const { low, high, ticks } = chartScale(min, max);
  const width = 640;
  const height = 144;
  const locations = points.map(({ value }, index) => ({
    x: points.length === 1 ? width / 2 : index * width / (points.length - 1),
    y: height * (high - value) / (high - low),
  }));
  const first = locations[0];
  const last = locations[locations.length - 1];
  let path = `M ${first.x} ${first.y}`;
  for (let index = 1; index < locations.length; index++) {
    const before = locations[index - 1];
    const point = locations[index];
    const middle = (before.x + point.x) / 2;
    path += ` C ${middle} ${before.y}, ${middle} ${point.y}, ${point.x} ${point.y}`;
  }
  const tickLabels = ticks.map(value => numberFormat.format(value));
  const format = new Set(tickLabels).size === ticks.length
    ? numberFormat : new Intl.NumberFormat('ru-RU', { maximumSignificantDigits: 16 });
  const unit = chart.unit ? ` ${escape(chart.unit)}` : '';
  const summary = points.map(point => `${point.label} — ${format.format(point.value)}${chart.unit ? ` ${chart.unit}` : ''}`).join(', ');
  return `<article class="panel trend">
    <h2>${escape(chart.title)}</h2>
    ${chart.value ? `<p class="trend-value">${escape(chart.value)}</p>` : ''}
    ${chart.detail ? `<p class="trend-detail">${escape(chart.detail)}</p>` : ''}
    <div class="chart" style="--grid-step:${100 / (ticks.length - 1)}%">
      <div class="chart-scale" aria-hidden="true">${ticks.map(value => `<span>${format.format(value)}${unit}</span>`).join('')}</div>
      <div class="chart-plot">
        <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="${escape(summary)}">
          <defs><linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ff88b6" stop-opacity=".40"/><stop offset="1" stop-color="#ff88b6" stop-opacity=".025"/></linearGradient></defs>
          <path class="chart-area" d="${path} L ${last.x} ${height} L ${first.x} ${height} Z" />
          <path class="chart-line" d="${path}" vector-effect="non-scaling-stroke" />
          ${locations.map(({ x, y }, index) => `<circle class="${index === locations.length - 1 ? 'chart-last' : 'chart-point'}" cx="${x}" cy="${y}" r="${index === locations.length - 1 ? 5 : 3}"><title>${escape(points[index].label)} — ${format.format(points[index].value)}${unit}</title></circle>`).join('')}
        </svg>
        <div class="chart-labels${points.length > 6 ? ' chart-labels-dense' : ''}" aria-hidden="true">${points.map(point => `<span>${escape(point.label)}</span>`).join('')}</div>
      </div>
    </div>
  </article>`;
}

function companionPanel(companion: NonNullable<Dashboard['companion']>) {
  return `<article class="panel companion"><div class="companion-visual" aria-hidden="true"><span></span></div>
    <div class="companion-copy"><h2>${escape(companion.title)}</h2>
      <dl class="measurements">${companion.items.map(item => `<div><dt>${escape(item.label)}</dt><dd>${escape(item.value)}</dd></div>`).join('')}</dl>
    </div>
  </article>`;
}

function breakdownPanel(breakdown: NonNullable<Dashboard['breakdown']>) {
  const max = Math.max(...breakdown.items.map(item => item.value));
  return `<article class="panel"><h2>${escape(breakdown.title)}</h2>
    <div class="bar-chart" style="--bar-count:${breakdown.items.length}">${breakdown.items.map(item => `
      <div class="bar-item">
        <div class="bar-track" aria-hidden="true">${item.value ? `<i style="height:${item.value / max * 100}%"></i>` : ''}</div>
        <strong>${escape(item.display ?? numberFormat.format(item.value))}</strong><span>${escape(item.label)}</span>
      </div>`).join('')}
    </div>
  </article>`;
}

function goalsPanel(goals: NonNullable<Dashboard['goals']>) {
  return `<article class="panel"><h2>${escape(goals.title)}</h2>
    <ul class="progress-list">${goals.items.map(item => `<li>
      ${icon('⊙')}<span>${escape(item.label)}</span>${progress(item.progress, item.label)}
      <strong>${numberFormat.format(item.progress)}%</strong>
    </li>`).join('')}</ul>
  </article>`;
}

function detailItem(item: { label: string; detail?: string }, symbol: string) {
  return `<li>${icon(symbol)}<div><strong>${escape(item.label)}</strong>
    ${item.detail ? `<p>${escape(item.detail)}</p>` : ''}</div></li>`;
}

export function renderDashboard(title: string, data: unknown): string {
  const heading = escape(text(title, 'Название'));
  const { subtitle, period, metrics, trend, companion, breakdown, goals, notes, updates } = readDashboard(data);
  const mainPanels = [trend && trendChart(trend), companion && companionPanel(companion)].filter(Boolean);
  const detailPanels = [
    breakdown && breakdownPanel(breakdown),
    goals && goalsPanel(goals),
    notes && `<article class="panel"><h2>${escape(notes.title)}</h2>
      <ul class="notes-list">${notes.items.map(item => detailItem(item, '▫')).join('')}</ul></article>`,
  ].filter(Boolean);
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${heading}</title><style>${styles}</style></head>
<body><main class="dashboard">
  <header class="heading"><div><h1>${heading}</h1>${subtitle ? `<p>${escape(subtitle)}</p>` : ''}</div>
    ${period ? `<p class="period">${icon('▣')}${escape(period)}</p>` : ''}
  </header>
  ${metrics.length ? `<dl class="metrics">${metrics.map(metric).join('')}</dl>` : ''}
  ${mainPanels.length ? `<section class="main-panels" aria-label="Обзор">${mainPanels.join('')}</section>` : ''}
  ${detailPanels.length ? `<section class="detail-panels" aria-label="Подробности">${detailPanels.join('')}</section>` : ''}
  ${updates.length ? `<section class="panel updates"><h2>${icon('◇')}Последние изменения</h2>
    <ul>${updates.map(item => detailItem(item, '✓')).join('')}</ul>
  </section>` : ''}
</main></body></html>`;
}

export const dashboardInstructions = `Дашборд оформит Кабинет, передавай данные без HTML. В data используй подходящие секции:
- subtitle, period — необязательные строки.
- metrics (до 4) — [{label,value,delta?,trend?:"up"|"down"|"flat",progress?:0–100}]. value и delta — отображаемые строки с единицами при необходимости.
- trend — {title,value?,detail?,unit?,points:[{label,value:число}]} с 1–12 точками в порядке времени. value в заголовке графика — отображаемая строка.
- companion — {title,items:[{label,value:строка}]} для связанных показателей.
- breakdown — {title,items:[{label,value:неотрицательное число,display?:строка}]} для сравнения величин.
- goals — {title,items:[{label,progress:0–100}]}.
- notes — {title,items:[{label,detail?}]} для действий или наблюдений.
- updates (до 4) — [{label,detail?}] для последних изменений.
Все секции необязательны, нужна хотя бы одна с данными. Не присылай пустые списки. В items до 6 записей. Используй факты из контекста и присланных данных.`;
