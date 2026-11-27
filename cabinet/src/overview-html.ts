type Style = Record<string, string>;

const tags = new Set([
  'a', 'article', 'aside', 'b', 'blockquote', 'br', 'caption', 'code', 'dd',
  'div', 'dl', 'dt', 'em', 'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3',
  'h4', 'h5', 'h6', 'header', 'hr', 'i', 'li', 'mark', 'ol', 'p', 'pre',
  's', 'section', 'small', 'span', 'strong', 'table', 'tbody', 'td', 'tfoot',
  'th', 'thead', 'time', 'tr', 'ul',
]);
const discarded = new Set([
  'audio', 'base', 'button', 'canvas', 'embed', 'form', 'iframe', 'img', 'input',
  'link', 'math', 'meta', 'noscript', 'object', 'picture', 'script', 'select',
  'source', 'style', 'svg', 'template', 'textarea', 'title', 'video',
]);

const color = {
  ink: 'var(--cabinet-text, #f5f5f5)',
  muted: 'var(--cabinet-muted, #a3a3a3)',
  dim: 'var(--cabinet-dim, #8f8f8f)',
  accent: 'var(--cabinet-accent-text, #83baff)',
  border: 'var(--cabinet-border, #ffffff1a)',
  panel: 'var(--cabinet-panel, #111111)',
  raised: 'var(--cabinet-raised, #1c1c1c)',
  quiet: 'var(--cabinet-quiet, #171717)',
  amber: 'var(--cabinet-amber-text, #ffd08a)',
};

function style(element: HTMLElement, values: Style) {
  for (const [property, value] of Object.entries(values)) element.style.setProperty(property, value);
}

function layoutStyles(compact: boolean): ReadonlyMap<string, Style> {
  return new Map<string, Style>([
    ['title-bar', {
      display: 'flex', 'justify-content': 'space-between', 'align-items': 'flex-end',
      'flex-wrap': 'wrap', gap: '9px 14px',
    }],
    ['hero', {
      display: 'grid', 'align-items': 'stretch',
      'grid-template-columns': compact ? '1fr' : 'minmax(0, 1fr) minmax(165px, 26%)',
      gap: compact ? '12px' : '23px', padding: compact ? '18px' : '21px 23px',
      background: `linear-gradient(115deg, #1a202b, ${color.quiet} 65%, ${color.panel})`,
      border: `1px solid ${color.border}`, 'border-radius': '20px', color: color.ink,
    }],
    ['intro', {
      display: 'grid', gap: '7px', 'align-content': 'center', 'min-width': '0',
    }],
    ['metric', {
      display: 'grid', 'align-content': 'center', 'justify-items': 'start', gap: '4px',
      padding: '13px 15px', background: color.panel, 'border-radius': '14px',
      border: `1px solid ${color.border}`, 'min-width': '0',
    }],
    ['columns', {
      display: 'grid',
      'grid-template-columns': compact ? '1fr' : 'repeat(2, minmax(0, 1fr))',
      gap: '10px',
    }],
    ['note', {
      display: 'grid', 'align-content': 'start', gap: '4px', padding: '13px 15px',
      background: color.panel, border: `1px solid ${color.border}`,
      'border-radius': '14px', 'min-width': '0',
    }],
    ['next', {
      display: 'flex', 'align-items': 'baseline', 'flex-wrap': 'wrap',
      gap: '4px 12px', padding: '0 2px',
    }],
  ]);
}

const roles = new Map<string, Style>([
  ['date', { color: color.muted, 'font-size': '13px', 'margin-top': '4px' }],
  ['label', {
    color: color.accent, 'font-size': '11px', 'font-weight': '700', 'line-height': '1.25',
    'letter-spacing': '.015em',
  }],
  ['badge', {
    'align-self': 'center', display: 'inline-flex', padding: '5px 9px',
    background: color.raised, border: `1px solid ${color.border}`, 'border-radius': '20px',
    color: color.muted, 'font-size': '11px', 'font-weight': '600', 'white-space': 'nowrap',
  }],
  ['value', {
    color: color.ink, 'font-size': '32px', 'font-weight': '750',
    'line-height': '1.08', 'letter-spacing': '-.045em', 'font-variant-numeric': 'tabular-nums',
  }],
  ['arrow', { color: color.accent, 'font-size': '.7em', 'margin-inline': '1px', 'vertical-align': '2px' }],
  ['caption', { color: color.muted, 'font-size': '12px', 'line-height': '1.3' }],
]);

const tones = new Map([
  ['amber', color.amber],
  ['blue', color.accent],
  ['muted', color.muted],
]);

const tagStyles = new Map<string, Style>([
  ['article', { display: 'grid', gap: '8px' }],
  ['section', { display: 'grid', gap: '8px' }],
  ['h1', { 'font-size': 'clamp(26px, 4vw, 34px)', 'font-weight': '750', 'line-height': '1.06', 'letter-spacing': '-.045em' }],
  ['h2', { 'font-size': 'clamp(22px, 3.5vw, 31px)', 'font-weight': '720', 'line-height': '1.06', 'letter-spacing': '-.04em' }],
  ['h3', { 'font-size': '15px', 'font-weight': '720', 'line-height': '1.23', 'letter-spacing': '-.017em' }],
  ['h4', { 'font-size': '14px', 'font-weight': '700' }],
  ['h5', { 'font-size': '13px', 'font-weight': '700' }],
  ['h6', { 'font-size': '13px', 'font-weight': '700' }],
  ['p', { color: color.muted, 'font-size': '13px', 'line-height': '1.4' }],
  ['small', { color: color.muted, 'font-size': '13px', 'font-weight': '650', 'letter-spacing': '0' }],
  ['ul', { 'padding-inline-start': '21px' }],
  ['ol', { 'padding-inline-start': '21px' }],
  ['li', { 'margin-bottom': '4px' }],
  ['dt', { 'font-weight': '700' }],
  ['dd', { 'margin-inline-start': '18px' }],
  ['blockquote', { 'padding-inline-start': '12px', 'border-inline-start': `3px solid ${color.accent}`, color: color.muted }],
  ['figure', { display: 'grid', gap: '5px' }],
  ['figcaption', { color: color.dim, 'font-size': '12px' }],
  ['table', { width: '100%', 'border-collapse': 'collapse', 'table-layout': 'fixed', 'text-align': 'start' }],
  ['caption', { padding: '5px 0', 'font-weight': '650', 'text-align': 'start' }],
  ['th', { padding: '6px 8px', border: `1px solid ${color.border}`, background: color.raised, 'text-align': 'start' }],
  ['td', { padding: '6px 8px', border: `1px solid ${color.border}` }],
  ['pre', { padding: '9px', 'white-space': 'pre-wrap', background: color.raised, 'border-radius': '9px' }],
  ['code', { 'font-family': 'ui-monospace, monospace', 'font-size': '.92em' }],
  ['hr', { border: '0', 'border-top': `1px solid ${color.border}` }],
]);

function applyTableAttributes(source: Element, target: HTMLElement) {
  for (const property of ['colspan', 'rowspan']) {
    const value = source.getAttribute(property);
    if (value && /^(?:[1-9]|1[0-9]|2[0-4])$/.test(value)) target.setAttribute(property, value);
  }
  const scope = source.getAttribute('scope');
  if (scope && ['row', 'col', 'rowgroup', 'colgroup'].includes(scope)) target.setAttribute('scope', scope);
}

/** Render the authored report using this window's structural styles and safe HTML subset. */
export function renderWeeklyOverview(markup: string, width: number): HTMLElement {
  const report = document.createElement('article');
  report.lang = 'ru';
  report.setAttribute('aria-label', 'Недельный отчёт');
  report.dataset.weeklyOverview = 'true';
  style(report, {
    display: 'grid', gap: '13px', 'max-width': '930px', margin: '0 auto', color: color.ink,
    'font-size': '14px', 'line-height': '1.42', 'min-width': '0',
  });

  if (markup.length > 256_000) {
    report.textContent = 'HTML-отчёт слишком большой для этого окна.';
    return report;
  }
  const layouts = layoutStyles(width < 580);
  // Parse in an inert template; its nodes and attributes never enter the live page.
  const template = document.createElement('template');
  template.innerHTML = markup;
  let nodeCount = 0;
  function appendSafe(input: Node, parent: HTMLElement, depth: number) {
    if (++nodeCount > 3000 || depth > 32) return;
    if (input.nodeType === Node.TEXT_NODE) {
      parent.append(document.createTextNode(input.textContent ?? ''));
      return;
    }
    if (input.nodeType !== Node.ELEMENT_NODE) return;
    const source = input as Element;
    const tag = source.localName;
    if (source.namespaceURI !== 'http://www.w3.org/1999/xhtml' || discarded.has(tag)) return;
    if (!tags.has(tag)) {
      for (const child of source.childNodes) appendSafe(child, parent, depth + 1);
      return;
    }
    // The HoH page cannot open network links. Keep link text as an ordinary span.
    const safe = document.createElement(tag === 'a' ? 'span' : tag);
    style(safe, { 'box-sizing': 'border-box', 'overflow-wrap': 'anywhere', margin: '0' });
    const base = tagStyles.get(tag);
    if (base) style(safe, base);
    const layout = source.getAttribute('data-layout');
    const preset = layout ? layouts.get(layout) : undefined;
    if (layout && preset) {
      safe.dataset.layout = layout;
      style(safe, preset);
    }
    const role = source.getAttribute('data-role');
    const roleStyle = role ? roles.get(role) : undefined;
    if (role && roleStyle) {
      safe.dataset.role = role;
      style(safe, roleStyle);
    }
    const tone = source.getAttribute('data-tone');
    const ink = tone ? tones.get(tone) : undefined;
    if (tone && ink) {
      safe.dataset.tone = tone;
      style(safe, { color: ink });
    }
    const label = source.getAttribute('aria-label');
    if (label && ['article', 'aside', 'section', 'table'].includes(tag)) safe.setAttribute('aria-label', label.slice(0, 150));
    if (tag === 'td' || tag === 'th') applyTableAttributes(source, safe);
    if (tag === 'time') {
      const dateTime = source.getAttribute('datetime');
      if (dateTime && /^\d{4}-\d{2}-\d{2}$/.test(dateTime)) safe.setAttribute('datetime', dateTime);
    }
    for (const child of source.childNodes) appendSafe(child, safe, depth + 1);
    parent.append(safe);
  }
  for (const child of template.content.childNodes) appendSafe(child, report, 0);
  if (!report.textContent?.trim()) {
    report.textContent = 'В HTML-отчёте пока нет текста.';
  }
  return report;
}
