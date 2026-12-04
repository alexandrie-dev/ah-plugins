import theme from './report-theme.css';

const textBlocks = 'h1,h2,h3,h4,h5,h6,p';
const hideMarker = 'data-cabinet-hidden';
const clearedMarker = 'data-cabinet-cleared';
const cabinetHidden = `:is([${hideMarker}],[${clearedMarker}])`;
const themeStyle = 'style[data-cabinet-report-theme]';

function serializeReport(doc: Document) {
  // Preserve quirks mode, leading comments and the document's own head, scripts and attributes.
  const xml = new XMLSerializer();
  return Array.from(doc.childNodes, child => child === doc.documentElement
    ? doc.documentElement.outerHTML : xml.serializeToString(child)).join('');
}

function syncVisibility(element: Element) {
  element.toggleAttribute('hidden', element.matches(cabinetHidden));
}

export function reportPreviewHtml(html: string) {
  if (!/data-cabinet-(hidden|cleared|report-theme)/i.test(html)) return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const hidden = doc.body.querySelectorAll(`:is(${textBlocks})${cabinetHidden}`);
  const style = doc.head.querySelector(themeStyle);
  const updateTheme = style && style.textContent !== theme;
  if (!hidden.length && !updateTheme) return html;
  if (updateTheme) style.textContent = theme;
  for (const element of hidden) {
    if (element instanceof HTMLElement) element.style.setProperty('display', 'none', 'important');
  }
  return serializeReport(doc);
}

// Only plain text controls enter the plugin DOM. The report itself runs in the native report view.
export function reportFields(original: string) {
  const panel = document.createElement('div');
  panel.className = 'cab-form cab-report-fields';
  const themeToggle = document.createElement('input');
  themeToggle.type = 'checkbox';
  const themeLabel = document.createElement('label');
  themeLabel.className = 'cab-theme-toggle';
  themeLabel.append(themeToggle, 'Тёмная палитра Кабинета');

  const textFields = document.createElement('div');
  textFields.className = 'cab-text-fields';
  const source = document.createElement('textarea');
  source.className = 'cab-input cab-html-input';
  source.setAttribute('aria-label', 'Исходный HTML');
  source.rows = 13;
  source.spellcheck = false;
  source.value = original;
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = 'Исходный HTML';
  details.append(summary, source);
  panel.append(themeLabel, textFields, details);

  let html = original;
  let doc: Document;
  function serialize() {
    html = serializeReport(doc);
    source.value = html;
  }

  function readSource() {
    doc = new DOMParser().parseFromString(html, 'text/html');
    themeToggle.checked = !!doc.head.querySelector(themeStyle);
    textFields.replaceChildren();
    const counts = new Map<string, number>();
    const cells = document.createElement('details');
    const cellSummary = document.createElement('summary');
    cellSummary.textContent = 'Ячейки таблицы';
    const cellFields = document.createElement('div');
    cellFields.className = 'cab-text-fields';
    cells.append(cellSummary, cellFields);
    let shown = 0;
    for (const element of doc.body.querySelectorAll(`${textBlocks},th,td`)) {
      if (element.closest(`[hidden]:not(${cabinetHidden}),noscript`)) continue;
      const paragraph = element.matches('p');
      const cell = element.matches('th,td');
      const formatted = element.childElementCount > 0;
      const plain = !formatted && (cell || element.matches(cabinetHidden) || !!element.textContent?.trim());
      if (!plain && !(paragraph && formatted)) continue;
      const kind = cell ? 'Ячейка' : paragraph ? 'Абзац' : 'Заголовок';
      const index = (counts.get(kind) ?? 0) + 1;
      counts.set(kind, index);
      const block = document.createElement('div');
      const caption = document.createElement('span');
      caption.className = 'cab-field-label';
      caption.textContent = kind + ' ' + index;
      if (plain) {
        const label = document.createElement('label');
        label.className = 'cab-field';
        const control = document.createElement('textarea');
        control.className = 'cab-input';
        control.rows = paragraph ? 2 : 1;
        control.value = element.textContent ?? '';
        control.onchange = () => {
          element.textContent = control.value;
          if (!cell) {
            element.toggleAttribute(clearedMarker, !control.value.trim());
            syncVisibility(element);
          }
          serialize();
        };
        label.append(caption, control);
        block.append(label);
      } else {
        block.append(caption);
      }
      if (!cell) {
        const visibility = document.createElement('label');
        visibility.className = 'cab-hide-text';
        const hide = document.createElement('input');
        hide.type = 'checkbox';
        hide.checked = element.hasAttribute(hideMarker);
        hide.setAttribute('aria-label', 'Скрыть ' + kind.toLowerCase() + ' ' + index);
        hide.onchange = () => {
          element.toggleAttribute(hideMarker, hide.checked);
          syncVisibility(element);
          serialize();
        };
        visibility.append(hide, 'Скрыть');
        block.append(visibility);
      }
      (cell ? cellFields : textFields).append(block);
      // Large generated documents remain fully editable in the source field.
      if (++shown >= 160) {
        const note = document.createElement('p');
        note.textContent = 'Остальной текст можно изменить в разделе «Исходный HTML».';
        textFields.append(note);
        break;
      }
    }
    if (cellFields.childElementCount) textFields.append(cells);
  }
  source.onchange = () => {
    html = source.value;
    readSource();
  };
  themeToggle.onchange = () => {
    doc.head.querySelector(themeStyle)?.remove();
    if (themeToggle.checked) {
      const style = doc.createElement('style');
      style.dataset.cabinetReportTheme = '';
      style.textContent = theme;
      doc.head.append(style);
    }
    serialize();
  };
  readSource();
  return { panel, html: () => html };
}
