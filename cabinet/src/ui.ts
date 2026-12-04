import { reportFields, reportPreviewHtml } from './report-editor.js';
import { createSelect } from './select.js';
import { connectSecretaryChat, type WorkspaceSdk } from './secretary-chat.js';
import { createTicketPanel } from './ticket.js';
import {
  createId, loadWorkspace, makeReport, moveCard, PRIORITIES, STATUSES, validateBoardTitle,
  type Board, type Card, type Priority, type Stage, type Workspace, type WorkspaceStore,
} from './workspace.js';
import staircase from './staircase.webp';
import styles from './tracker.css';

type Page = 'home' | 'board' | 'cards' | 'reports';
type Child = Node | string | null | undefined;
type Icon = keyof typeof symbols;

const pages = { home: 'Главная', board: 'Доска', cards: 'Карточки', reports: 'Отчёты' } as const;
const symbols = {
  home: '◫', board: '▥', cards: '☷', reports: '▤', plus: '+', filter: '▽', search: '⌕',
  close: '×', more: '⋯', flag: '⚐', date: '▦', one: '◇', chat: '✦', move: '↔',
  back: '←', settings: '☷', check: '✓', category: '◇', chevron: '⌄',
} as const;
const pageIcons: Record<Page, Icon> = { home: 'home', board: 'board', cards: 'cards', reports: 'reports' };
const stages = Object.keys(STATUSES) as Stage[];
const priorities = Object.keys(PRIORITIES) as Priority[];

function node<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: Child[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  for (const child of children) if (child != null) element.append(child);
  return element;
}

function icon(name: Icon) {
  const element = node('span', 'cab-icon', symbols[name]);
  element.dataset.icon = name;
  element.setAttribute('aria-hidden', 'true');
  return element;
}

function button(label: string, action: (event: MouseEvent) => void, className = 'cab-button', glyph?: Icon) {
  const element = node('button', className, glyph ? icon(glyph) : null, node('span', '', label));
  element.type = 'button';
  element.onclick = action;
  return element;
}

function iconButton(label: string, glyph: Icon, action: (event: MouseEvent) => void) {
  const element = node('button', 'cab-icon-button', icon(glyph));
  element.type = 'button';
  element.title = label;
  element.setAttribute('aria-label', label);
  element.onclick = action;
  return element;
}

function select(name: string, options: [string, string][], value: string) {
  const element = createSelect(options, value, 'cab-input');
  element.name = name;
  return element;
}

function input(name: string, value = '', type = 'text') {
  const element = node('input', 'cab-input');
  element.type = type;
  element.name = name;
  element.value = value;
  return element;
}

function textarea(name: string, value = '', rows = 4) {
  const element = node('textarea', 'cab-input');
  element.name = name;
  element.value = value;
  element.rows = rows;
  return element;
}

function field(label: string, control: HTMLElement) {
  if (control.getAttribute('role') === 'combobox') control.setAttribute('aria-label', label);
  return node('label', 'cab-field', node('span', 'cab-field-label', label), control);
}

function date(dateString: string) {
  if (!dateString) return '';
  const parsed = new Date(dateString.length === 10 ? dateString + 'T12:00:00' : dateString);
  if (Number.isNaN(parsed.getTime())) return dateString;
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(parsed);
}

function priorityLabel(priority: Priority) {
  const element = node('span', 'cab-priority', icon('flag'), PRIORITIES[priority]);
  element.dataset.priority = priority;
  return element;
}

function dueLabel(dueOn: string) {
  return dueOn ? node('span', 'cab-due', icon('date'), date(dueOn)) : null;
}

function cardProgress(value: number) {
  const fill = node('span', 'cab-progress-fill');
  fill.style.width = value + '%';
  const track = node('span', 'cab-progress-track', fill);
  track.setAttribute('aria-hidden', 'true');
  return node('div', 'cab-progress', track, node('span', 'cab-progress-value', value + '%'));
}

function cardPeople(card: Card) {
  const names = [...new Set([card.details?.assignee, ...(card.details?.participants ?? [])])].filter((name): name is string => Boolean(name));
  if (!names.length) return null;
  const people = node('span', 'cab-card-people');
  people.setAttribute('aria-label', names.join(', '));
  for (const name of names.slice(0, 2)) {
    const initials = name.trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join('');
    const avatar = node('span', 'cab-card-avatar', initials.toLocaleUpperCase('ru'));
    avatar.title = name;
    people.append(avatar);
  }
  if (names.length > 2) people.append(node('span', 'cab-card-people-count', '+' + (names.length - 2)));
  return people;
}

function boardOptions(state: Workspace, includeNone = true): [string, string][] {
  return [...(includeNone ? [['', 'Без доски'] as [string, string]] : []), ...state.boards.map((board): [string, string] => [board.id, board.title])];
}

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function frame(title: string, body: HTMLElement) {
  return node('section', 'cab-empty', node('h2', '', title), body);
}

export function mount(root: HTMLElement, sdk?: WorkspaceSdk): void {
  const style = node('style', '', styles);
  const app = node('div', 'cab-app');
  root.replaceChildren(style, app);
  function load() {
    app.replaceChildren(node('div', 'cab-loading', 'Открываем кабинет…'));
    void loadWorkspace(sdk?.storage).then(store => start(app, store, sdk)).catch(error => {
      app.replaceChildren(node('div', 'cab-loading', node('p', '', message(error)), button('Повторить', load)));
    });
  }
  load();
}

function start(app: HTMLElement, store: WorkspaceStore, sdk?: WorkspaceSdk) {
  let page: Page = 'home';
  let boardId = store.state.boards[0]?.id ?? '';
  let selectedReport: string | null = null;
  let searchQuery = '';
  let priorityFilter: Priority | '' = '';
  let filtersOpen = false;
  let activeCard: string | undefined;
  let activeTicketSnapshot: Card | undefined;
  let refreshCardResults: (() => void) | undefined;
  let activeDialog: HTMLDialogElement | null = null;
  let editingReport = false;
  const toolbar = node('header', 'cab-toolbar');
  const body = node('main', 'cab-content');
  const ticketRail = node('div', 'cab-ticket-rail');
  ticketRail.hidden = true;
  const alerts = node('div', 'cab-alerts');
  alerts.setAttribute('aria-live', 'polite');
  app.replaceChildren(node('div', 'cab-main', toolbar, body), ticketRail, alerts);
  void sdk?.appearance?.useHostBackground().then(() => {
    app.classList.add('cab-host-background');
  }, () => {});
  app.addEventListener('keydown', event => {
    if (event.key === 'Escape' && activeCard && !activeDialog && !event.defaultPrevented) {
      event.preventDefault();
      closeTicket();
    }
  });

  const secretary = connectSecretaryChat(sdk, store, () => {
    const card = store.state.cards.find(item => item.id === activeCard);
    return {
      page, boardId: card ? card.boardId : page === 'board' ? boardId : null, cardId: card?.id,
      reportId: page === 'home' ? store.state.homeReportId : page === 'reports' ? selectedReport ?? undefined : undefined,
    };
  });
  const reportApi = sdk?.reportPreview;
  let currentPreview: { element: HTMLElement; id: string; html: string } | null = null;
  let previewRequest = 0;
  const resizeObserver = new ResizeObserver(updatePreviewBounds);
  const viewport = body;
  viewport.addEventListener('scroll', updatePreviewBounds);
  window.addEventListener('resize', updatePreviewBounds);

  function previewBounds() {
    const rectangle = currentPreview?.element.getBoundingClientRect();
    if (!rectangle) return null;
    const content = body.getBoundingClientRect();
    const x = Math.max(0, rectangle.left, content.left);
    const headingBottom = body.querySelector('.cab-heading')?.getBoundingClientRect().bottom ?? 0;
    const y = Math.max(0, rectangle.top, headingBottom, content.top);
    const right = Math.min(window.innerWidth, rectangle.right, content.right);
    const bottom = Math.min(window.innerHeight, content.bottom, rectangle.bottom);
    return right - x > 10 && bottom - y > 10 ? { x, y, width: right - x, height: bottom - y } : null;
  }

  function updatePreviewBounds() {
    if (currentPreview) reportApi?.resize(activeDialog?.open ? null : previewBounds());
  }

  function stopPreview() {
    if (!currentPreview) return;
    previewRequest++;
    resizeObserver.unobserve(currentPreview.element);
    currentPreview = null;
    reportApi?.close();
  }

  function showPreview(element: HTMLElement, report: Workspace['reports'][number]) {
    if (currentPreview?.id === report.id && currentPreview.html === report.html) {
      resizeObserver.unobserve(currentPreview.element);
      currentPreview.element = element;
      resizeObserver.observe(element);
      updatePreviewBounds();
      return;
    }
    stopPreview();
    if (!reportApi) {
      element.append(node('p', '', 'Для просмотра HTML нужен обновлённый HoH.'));
      return;
    }
    currentPreview = { element, id: report.id, html: report.html };
    resizeObserver.observe(element);
    const request = ++previewRequest;
    const bounds = previewBounds();
    if (!bounds) {
      stopPreview();
      offerPreview(element, report);
      return;
    }
    void reportApi.open({ html: reportPreviewHtml(report.html), bounds }).then(() => {
      if (request === previewRequest) updatePreviewBounds();
    }).catch(error => {
      if (request !== previewRequest) return;
      const failedPreview = currentPreview?.element;
      stopPreview();
      if (failedPreview) {
        offerPreview(failedPreview, report);
        failedPreview.prepend(node('p', '', message(error)));
      }
    });
  }

  function offerPreview(element: HTMLElement, report: Workspace['reports'][number]) {
    element.replaceChildren(button('Открыть отчёт', () => {
      element.replaceChildren();
      showPreview(element, report);
    }));
  }

  function showFailure(container: HTMLElement, error: unknown) {
    if (typeof error !== 'object' || error === null || !('code' in error) || error.code !== 'conflict') {
      container.textContent = message(error);
      return;
    }
    const text = node('span', '', 'Кабинет изменился в другом окне. При загрузке несохранённый черновик будет закрыт.');
    const reload = button('Загрузить актуальные данные', async () => {
      reload.disabled = true;
      const dialog = activeDialog;
      app.inert = true;
      if (dialog) dialog.inert = true;
      try {
        await store.reload();
        editingReport = false;
        activeDialog?.close();
        closeTicket(false);
        alerts.replaceChildren();
        paint();
      } catch (failure) {
        text.textContent = message(failure);
        reload.disabled = false;
      } finally {
        app.inert = false;
        if (dialog) dialog.inert = false;
      }
    });
    container.replaceChildren(text, reload);
  }

  function notify(text: string, error = false) {
    const item = node('div', error ? 'cab-toast cab-toast-error' : 'cab-toast', text);
    alerts.replaceChildren(item);
    window.setTimeout(() => item.remove(), 4500);
  }

  function mutate(update: (draft: Workspace) => void) {
    return store.save(update).then(() => paint());
  }

  async function move(id: string, update: (draft: Workspace) => void, keyboard = false) {
    try {
      await store.save(update);
      const selector = `[data-card="${id}"] .cab-card-title`;
      const restoreFocus = keyboard && document.activeElement?.matches(selector);
      refreshCardResults?.();
      syncTicket();
      if (restoreFocus) body.querySelector<HTMLElement>(selector)?.focus();
    } catch (error) {
      const item = node('div', 'cab-toast cab-toast-error');
      showFailure(item, error);
      alerts.replaceChildren(item);
      if (!item.querySelector('button')) window.setTimeout(() => item.remove(), 4500);
    }
  }

  function navigate(next: Page) {
    if (next === page) return;
    stopPreview();
    closeTicket(false);
    page = next;
    selectedReport = next === 'reports' && store.state.reports.length === 1 ? store.state.reports[0].id : null;
    searchQuery = '';
    filtersOpen = false;
    body.scrollTop = 0;
    paint();
  }

  function markTicketSelection() {
    for (const item of body.querySelectorAll<HTMLElement>('[data-card]')) {
      const selected = item.dataset.card === activeCard;
      item.classList.toggle('cab-card-current', selected);
      item.querySelector('.cab-card-title, .cab-table-title')?.setAttribute('aria-expanded', String(selected));
    }
  }

  function closeTicket(restoreFocus = true) {
    if (!activeCard) return;
    const previous = activeCard;
    activeCard = undefined;
    activeTicketSnapshot = undefined;
    ticketRail.replaceChildren();
    ticketRail.hidden = true;
    app.classList.remove('cab-ticket-open');
    markTicketSelection();
    if (restoreFocus) body.querySelector<HTMLButtonElement>(`[data-card="${previous}"] :is(.cab-card-title, .cab-table-title)`)
      ?.focus({ preventScroll: true });
  }

  function showTicket(card: Card) {
    if (activeCard === card.id) return;
    activeCard = card.id;
    activeTicketSnapshot = card;
    const ticket = createTicketPanel({
      card,
      boards: () => store.state.boards,
      showFailure,
      close: () => closeTicket(),
      async commit(update) {
        const saved = await store.save(draft => {
          const current = draft.cards.find(item => item.id === card.id);
          if (!current) throw new Error('Карточка больше не существует.');
          const previousBoard = current.boardId;
          const previousStage = current.stage;
          update(current);
          const { boardId: nextBoard, stage: nextStage } = current;
          if (previousBoard !== nextBoard || previousStage !== nextStage) {
            current.boardId = previousBoard;
            current.stage = previousStage;
            moveCard(draft, card.id, nextBoard, nextStage);
          }
        });
        const current = saved.cards.find(item => item.id === card.id);
        if (!current) throw new Error('Карточка больше не существует.');
        if (ticketRail.firstElementChild === ticket) activeTicketSnapshot = current;
        refreshCardResults?.();
        syncTicket();
        return current;
      },
    });
    ticketRail.replaceChildren(ticket);
    ticketRail.hidden = false;
    app.classList.add('cab-ticket-open');
    markTicketSelection();
    ticket.tabIndex = -1;
    ticket.focus({ preventScroll: true });
  }

  function navigation() {
    const sections = node('nav', 'cab-nav');
    sections.setAttribute('aria-label', 'Разделы кабинета');
    for (const key of Object.keys(pages) as Page[]) {
      const reading = key === 'reports' && page === key && selectedReport !== null;
      const entry = reading
        ? button('Все отчёты', showReportLibrary, 'cab-nav-item', 'back')
        : button(pages[key], () => navigate(key), 'cab-nav-item', pageIcons[key]);
      entry.dataset.page = key;
      if (page === key) entry.setAttribute('aria-current', 'page');
      sections.append(entry);
    }
    return sections;
  }

  async function openSecretary() {
    try {
      await secretary.open();
      notify('Контекст передан секретарю');
    } catch (error) {
      notify(message(error), true);
    }
  }

  async function getProposal() {
    try {
      const proposal = await secretary.readProposal();
      if (!proposal) {
        notify('Секретарь ещё не подготовил правки или отчёт');
        return;
      }
      const changes = node('ul', 'cab-proposal-list', ...proposal.descriptions.map(description => node('li', '', description)));
      const summary = node('div', 'cab-form', proposal.reply ? node('p', 'cab-dialog-description', proposal.reply) : null, changes);
      openDialog('Предложение секретаря', summary, 'Применить', async () => {
        await mutate(proposal.apply);
        notify('Предложение применено');
      });
    } catch (error) {
      notify(message(error), true);
    }
  }

  function searchControl(placeholder: string, refresh: () => void) {
    const search = input('search', searchQuery, 'search');
    search.placeholder = placeholder;
    search.setAttribute('aria-label', placeholder);
    search.oninput = () => {
      searchQuery = search.value;
      refresh();
    };
    return node('label', 'cab-search', icon('search'), search);
  }

  function secretaryActions() {
    const open = button('Секретарь', () => void openSecretary(), 'cab-button cab-secretary', 'chat');
    const get = button('Забрать правки/отчёт', () => void getProposal(), 'cab-button cab-secretary');
    if (!sdk?.secretary) {
      open.disabled = true;
      get.disabled = true;
      open.title = get.title = 'Нужен SDK секретаря HoH';
    }
    return node('div', 'cab-toolbar-actions', open, get);
  }

  function paintToolbar() {
    toolbar.dataset.page = page;
    toolbar.replaceChildren(
      node('div', 'cab-breadcrumb', icon('one'), node('span', '', 'Кабинет'), node('span', 'cab-slash', '/'), node('strong', '', pages[page])),
      node('div', 'cab-chapter',
        node('div', '', node('h1', 'cab-chapter-title', 'Кабинет')),
        secretaryActions()),
      navigation(),
    );
  }

  function query() {
    return searchQuery.trim().toLocaleLowerCase('ru');
  }

  function filteredCards(cards: Card[], term = query(), priority = priorityFilter) {
    return cards.filter(card => (!priority || card.priority === priority)
      && (!term || (card.title + ' ' + card.description + ' ' + (card.category ?? '')).toLocaleLowerCase('ru').includes(term)));
  }

  function filterControl(refresh: () => void) {
    const toggle = button('Фильтр', () => {
      filtersOpen = !filtersOpen;
      wrapper.replaceWith(filterControl(refresh));
    }, 'cab-button', 'filter');
    toggle.setAttribute('aria-expanded', String(filtersOpen));
    if (priorityFilter) toggle.classList.add('cab-filter-active');
    const wrapper = node('div', 'cab-filter', toggle);
    if (filtersOpen) {
      const options: [string, string][] = [['', 'Все приоритеты'], ...priorities.map((key): [string, string] => [key, PRIORITIES[key]])];
      const control = select('priority', options, priorityFilter);
      control.onchange = () => {
        priorityFilter = control.value as Priority | '';
        filtersOpen = false;
        wrapper.replaceWith(filterControl(refresh));
        refresh();
      };
      wrapper.append(node('div', 'cab-filter-popup', field('Приоритет', control)));
    }
    return wrapper;
  }

  function heading(label: string, count: HTMLElement, left: Child, ...actions: Child[]) {
    return node('div', 'cab-heading',
      node('div', 'cab-heading-label', node('h2', '', label), count, left),
      node('div', 'cab-heading-actions', ...actions));
  }

  function paintBoard() {
    const board = store.state.boards.find(item => item.id === boardId);
    if (!board) {
      body.append(frame('Создайте первую доску',
        button('Новая доска', () => showBoard(), 'cab-button cab-primary', 'plus')));
      return;
    }
    const count = node('span', 'cab-count', '0');
    const boardSelect = select('board', boardOptions(store.state, false), boardId);
    boardSelect.setAttribute('aria-label', 'Доска');
    boardSelect.onchange = () => {
      closeTicket(false);
      boardId = boardSelect.value;
      body.scrollTop = 0;
      paintBody();
      body.querySelector<HTMLElement>('.cab-board-selector [role=combobox]')?.focus();
    };
    const selector = node('div', 'cab-board-selector', boardSelect, icon('chevron'));
    const management = node('details', 'cab-board-settings');
    const summary = node('summary', 'cab-button cab-board-settings-toggle', icon('settings'));
    summary.title = 'Настройки доски';
    summary.setAttribute('aria-label', 'Настройки доски');
    management.append(summary, node('div', 'cab-board-menu',
      button('Новая доска', () => { management.open = false; showBoard(); }, 'cab-menu-item', 'plus'),
      button('Переименовать доску', () => { management.open = false; showBoard(board); }, 'cab-menu-item')));
    const kanban = node('div', 'cab-kanban');
    kanban.setAttribute('aria-label', board.title);
    function refresh() {
      const cards = filteredCards(store.state.cards.filter(card => card.boardId === boardId));
      count.textContent = String(cards.length);
      paintColumns(kanban, cards, boardId);
    }
    refreshCardResults = refresh;
    body.append(heading('Доска задач', count, selector,
      searchControl('Поиск задач…', refresh), filterControl(refresh), management,
      button('Задача', () => showCard(), 'cab-button cab-primary', 'plus')), kanban);
    refresh();
  }

  function paintColumns(kanban: HTMLElement, cards: Card[], board: string) {
    kanban.replaceChildren();
    for (const stage of stages) {
      const current = cards.filter(card => card.stage === stage);
      const cardsList = node('div', 'cab-column-cards');
      const column = node('section', 'cab-column',
        node('div', 'cab-column-head', node('span', 'cab-column-mark', stage === 'done' ? icon('check') : null), node('h3', '', STATUSES[stage]),
          node('span', 'cab-column-count', String(current.length)),
          iconButton('Задача в колонке «' + STATUSES[stage] + '»', 'plus', () => showCard(undefined, stage))),
        cardsList);
      column.dataset.stage = stage;
      for (const card of current) cardsList.append(cardTile(card, board));
      if (!current.length) cardsList.append(node('div', 'cab-column-placeholder', 'Нет карточек'));
      if (stage === 'done') {
        const steps = node('img', 'cab-done-decor');
        steps.src = staircase;
        steps.alt = '';
        column.append(steps);
      }
      kanban.append(column);
    }
  }

  function cardTile(card: Card, board: string) {
    const headline = button(card.title, () => showCard(card), 'cab-card-title');
    headline.title = card.title;
    const menu = iconButton('Переместить карточку', 'more', () => showMove(card));
    const element = card.stage === 'done'
      ? node('article', 'cab-card cab-card-done', node('span', 'cab-done-check', icon('check')), headline,
        card.dueOn ? node('time', 'cab-done-date', date(card.dueOn)) : null, menu)
      : node('article', 'cab-card',
        node('div', 'cab-card-head', card.category
          ? node('span', 'cab-card-category', icon('category'), node('span', '', card.category)) : null, menu),
        headline, card.progress === undefined ? null : cardProgress(card.progress),
        card.description ? node('p', 'cab-card-description', card.description) : null,
        node('div', 'cab-card-meta', dueLabel(card.dueOn), priorityLabel(card.priority), cardPeople(card)));
    element.dataset.card = card.id;
    element.classList.toggle('cab-card-current', card.id === activeCard);
    headline.setAttribute('aria-expanded', String(card.id === activeCard));
    element.onclick = event => {
      if (!(event.target as Element).closest('button')) showCard(card);
    };
    let pointer: { id: number; x: number; y: number } | undefined;
    let highlighted: HTMLElement | null = null;
    let dragged = false;
    function clearDrag() {
      pointer = undefined;
      element.classList.remove('cab-dragging');
      highlighted?.classList.remove('cab-drop');
      highlighted = null;
    }
    element.onpointerdown = event => {
      if (!event.isPrimary || event.button !== 0) return;
      dragged = false;
      if (event.pointerType === 'touch' || (event.target as Element).closest('.cab-icon-button')) return;
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
      element.setPointerCapture(event.pointerId);
    };
    element.onpointermove = event => {
      if (pointer?.id !== event.pointerId) return;
      if (!dragged && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < 6) return;
      dragged = true;
      element.classList.add('cab-dragging');
      const column = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('.cab-column') ?? null;
      if (highlighted !== column) {
        highlighted?.classList.remove('cab-drop');
        highlighted = column;
        highlighted?.classList.add('cab-drop');
      }
    };
    element.onpointerup = event => {
      if (pointer?.id !== event.pointerId) return;
      clearDrag();
      if (!dragged) return;
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      const stage = hit?.closest<HTMLElement>('.cab-column')?.dataset.stage as Stage | undefined;
      const target = hit?.closest<HTMLElement>('[data-card]');
      if (!stage || target?.dataset.card === card.id) return;
      const cardsInColumn = store.state.cards.filter(item => item.boardId === board && item.stage === stage && item.id !== card.id);
      const targetIndex = target ? cardsInColumn.findIndex(item => item.id === target.dataset.card) : -1;
      const bounds = target?.getBoundingClientRect();
      const offset = bounds && event.clientY >= bounds.y + bounds.height / 2 ? 1 : 0;
      const before = targetIndex < 0 ? undefined : cardsInColumn[targetIndex + offset]?.id;
      void move(card.id, draft => moveCard(draft, card.id, board, stage, before));
    };
    element.onpointercancel = element.onlostpointercapture = clearDrag;
    element.addEventListener('click', event => {
      if (dragged && event.detail > 0) event.stopImmediatePropagation();
    }, true);
    headline.setAttribute('aria-keyshortcuts', 'Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown');
    headline.onkeydown = event => {
      const key = event.key;
      if (!event.altKey || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) return;
      event.preventDefault();
      const term = query();
      const priority = priorityFilter;
      void move(card.id, draft => {
        const current = draft.cards.find(item => item.id === card.id);
        if (!current || current.boardId !== board) return;
        if (key === 'ArrowRight' || key === 'ArrowLeft') {
          const stage = stages[stages.indexOf(current.stage) + (key === 'ArrowRight' ? 1 : -1)];
          if (stage) moveCard(draft, current.id, board, stage);
          return;
        }
        const column = draft.cards.filter(item => item.boardId === board && item.stage === current.stage);
        const visible = filteredCards(column, term, priority);
        const index = visible.indexOf(current);
        const down = key === 'ArrowDown';
        const neighbor = visible[index + (down ? 1 : -1)];
        if (index < 0 || !neighbor) return;
        const before = down ? column[column.indexOf(neighbor) + 1] : neighbor;
        moveCard(draft, current.id, board, current.stage, before?.id);
      }, true);
    };
    return element;
  }

  function paintCards() {
    const count = node('span', 'cab-count', '0');
    const results = node('div');
    function refresh() {
      const cards = filteredCards(store.state.cards);
      count.textContent = String(cards.length);
      paintCardList(results, cards);
      markTicketSelection();
    }
    refreshCardResults = refresh;
    body.append(heading('Карточки', count, null, searchControl('Поиск карточек…', refresh),
      filterControl(refresh), button('Карточка', () => showCard(), 'cab-button cab-primary', 'plus')), results);
    refresh();
  }

  function paintCardList(results: HTMLElement, cards: Card[]) {
    results.replaceChildren();
    if (!cards.length) {
      const filtering = !!(query() || priorityFilter);
      results.append(frame(filtering ? 'Карточки не найдены' : 'Карточек пока нет',
        node('p', '', filtering ? 'Измените поиск или фильтр.' : 'Создайте карточку и добавьте её на доску, когда она понадобится.')));
      return;
    }
    const table = node('table', 'cab-table');
    const header = node('tr');
    for (const name of ['Карточка', 'Приоритет', 'Статус', 'Доска', 'Срок']) header.append(node('th', '', name));
    table.append(node('thead', '', header));
    const rows = node('tbody');
    for (const card of cards) {
      const board = store.state.boards.find(item => item.id === card.boardId);
      const stage = node('span', 'cab-status', STATUSES[card.stage]);
      stage.dataset.stage = card.stage;
      const row = node('tr', '',
        node('td', '', button(card.title, () => showCard(card), 'cab-table-title'), card.description ? node('small', '', card.description) : null),
        node('td', '', priorityLabel(card.priority)),
        node('td', '', stage), node('td', '', board?.title ?? 'Без доски'),
        node('td', '', dueLabel(card.dueOn) ?? '—'));
      row.dataset.card = card.id;
      row.onclick = event => {
        if (!(event.target as Element).closest('button')) showCard(card);
      };
      rows.append(row);
    }
    table.append(rows);
    results.append(node('div', 'cab-table-scroll', table));
  }

  function showReportLibrary() {
    const previous = selectedReport;
    selectedReport = null;
    stopPreview();
    paint();
    const entry = Array.from(body.querySelectorAll<HTMLButtonElement>('.cab-report-entry'))
      .find(item => item.dataset.reportId === previous);
    (entry ?? body.querySelector<HTMLInputElement>('input[type=search]'))?.focus();
  }

  function paintDocument(report: Workspace['reports'][number]) {
    const documentView = node('section', 'cab-document');
    documentView.setAttribute('aria-label', report.title);
    body.replaceChildren(documentView);
    body.scrollTop = 0;
    const actions = toolbar.querySelector('.cab-toolbar-actions');
    actions?.querySelector('.cab-edit-report')?.remove();
    actions?.prepend(button('Редактировать', () => editReport(report), 'cab-button cab-edit-report'));
    showPreview(documentView, report);
  }

  function editReport(report: Workspace['reports'][number]) {
    editingReport = true;
    stopPreview();
    const fields = reportFields(report.html);
    const error = node('div', 'cab-form-error');
    error.setAttribute('role', 'alert');
    const toggle = button('Предпросмотр', togglePreview);
    const cancel = button('Отмена', finish);
    const save = button('Сохранить', async () => {
      save.disabled = toggle.disabled = cancel.disabled = true;
      fields.panel.inert = true;
      try {
        const html = fields.html();
        await store.save(draft => {
          const target = draft.reports.find(item => item.id === report.id);
          if (!target || target.html !== report.html) throw new Error('Отчёт изменился. Откройте его заново.');
          target.html = html;
        });
        finish();
      } catch (failure) {
        showFailure(error, failure);
      } finally {
        save.disabled = toggle.disabled = cancel.disabled = false;
        fields.panel.inert = false;
      }
    }, 'cab-button cab-primary');
    const bar = node('div', 'cab-editor-bar', node('h2', '', report.title),
      node('div', 'cab-toolbar-actions', cancel, toggle, save));
    toolbar.replaceChildren(bar, error);
    body.replaceChildren(fields.panel);
    body.scrollTop = 0;
    fields.panel.querySelector('input')?.focus();

    let previewing = false;
    function togglePreview() {
      if (previewing) {
        stopPreview();
        body.replaceChildren(fields.panel);
        toggle.textContent = 'Предпросмотр';
      } else {
        const view = node('section', 'cab-document');
        view.setAttribute('aria-label', 'Предпросмотр отчёта');
        body.replaceChildren(view);
        showPreview(view, { ...report, html: fields.html() });
        toggle.textContent = 'К правкам';
      }
      previewing = !previewing;
    }

    function finish() {
      editingReport = false;
      stopPreview();
      paint();
      if (page === 'home' && store.state.homeReportId === report.id) {
        const saved = store.state.reports.find(item => item.id === report.id);
        if (saved) paintDocument(saved);
      }
      toolbar.querySelector<HTMLButtonElement>('.cab-edit-report')?.focus();
    }
  }

  function paintReports() {
    const selected = store.state.reports.find(report => report.id === selectedReport);
    if (selected) {
      paintDocument(selected);
      return;
    }
    const count = node('span', 'cab-count', '0');
    const results = node('div');
    function refresh() {
      const term = query();
      const reports = store.state.reports.filter(report => !term || report.title.toLocaleLowerCase('ru').includes(term));
      count.textContent = String(reports.length);
      if (!reports.length) {
        results.replaceChildren(frame(term ? 'Отчёты не найдены' : 'Отчётов пока нет',
          node('p', '', term ? 'Попробуйте изменить запрос.' : 'Добавьте HTML или попросите секретаря подготовить отчёт.')));
        return;
      }
      const list = node('div', 'cab-report-list');
      for (const report of reports) {
        const entry = button(report.title, () => {
          selectedReport = report.id;
          paint();
          toolbar.querySelector<HTMLButtonElement>('[data-page="reports"]')?.focus();
        }, 'cab-report-entry', 'reports');
        entry.dataset.reportId = report.id;
        entry.append(node('small', '', date(report.createdAt)));
        list.append(entry);
      }
      results.replaceChildren(list);
    }
    body.append(heading('Отчёты', count, null, searchControl('Поиск по отчётам…', refresh),
      button('Добавить отчёт', showReportForm, 'cab-button cab-primary', 'plus')), results);
    refresh();
  }

  function paintHome() {
    const report = store.state.reports.find(item => item.id === store.state.homeReportId);
    if (!report) {
      stopPreview();
      body.append(frame('Дашборд от секретаря', node('p', '',
        'Попросите секретаря собрать дашборд и примените его предложение. Последний подтверждённый дашборд появится здесь.')));
      return;
    }
    if (currentPreview?.id === report.id) {
      paintDocument(report);
      return;
    }
    stopPreview();
    body.append(node('section', 'cab-empty', node('h2', '', report.title), node('p', '', date(report.createdAt)),
      button('Открыть дашборд', () => paintDocument(report), 'cab-button cab-primary', 'home')));
  }

  function paintBody() {
    refreshCardResults = undefined;
    if (page !== 'reports' && page !== 'home') stopPreview();
    body.replaceChildren();
    if (page === 'home') paintHome();
    else if (page === 'board') paintBoard();
    else if (page === 'cards') paintCards();
    else paintReports();
  }

  function paint() {
    if (!store.state.boards.some(board => board.id === boardId)) boardId = store.state.boards[0]?.id ?? '';
    if (selectedReport !== null && !store.state.reports.some(report => report.id === selectedReport)) {
      selectedReport = null;
      stopPreview();
    }
    if (!editingReport) {
      paintToolbar();
      paintBody();
    }
    syncTicket();
  }

  function syncTicket() {
    if (activeCard) {
      const current = store.state.cards.find(card => card.id === activeCard);
      if (!current) closeTicket(false);
      else if (JSON.stringify(current) !== JSON.stringify(activeTicketSnapshot)) {
        activeTicketSnapshot = current;
        ticketRail.firstElementChild?.dispatchEvent(new CustomEvent<Card>('cabinet-ticket-sync', { detail: current }));
      }
    }
  }

  function openDialog(title: string, fields: HTMLElement, saveLabel: string, save: () => Promise<void>) {
    if (activeDialog) return;
    const error = node('div', 'cab-form-error');
    error.setAttribute('role', 'alert');
    const dialog = node('dialog', 'cab-dialog');
    dialog.setAttribute('aria-label', title);
    const close = () => dialog.close();
    const commit = button(saveLabel, () => void submit(), 'cab-button cab-primary');
    let busy = false;
    async function submit() {
      if (busy) return;
      busy = true;
      commit.disabled = true;
      error.textContent = '';
      try {
        await save();
        close();
      } catch (failure) {
        showFailure(error, failure);
      } finally {
        busy = false;
        commit.disabled = false;
      }
    }
    dialog.append(node('div', 'cab-dialog-head', node('h2', '', title), iconButton('Закрыть', 'close', () => { if (!busy) close(); })),
      fields, error, node('div', 'cab-dialog-footer', node('div', 'cab-dialog-actions',
        button('Отмена', () => { if (!busy) close(); }), commit)));
    dialog.onclose = () => {
      activeDialog = null;
      dialog.remove();
      updatePreviewBounds();
    };
    dialog.oncancel = event => { if (busy) event.preventDefault(); };
    dialog.onkeydown = event => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        void submit();
      }
    };
    app.append(dialog);
    activeDialog = dialog;
    dialog.showModal();
    updatePreviewBounds();
    return dialog;
  }

  function showBoard(board?: Board) {
    const title = input('title', board?.title ?? '');
    title.placeholder = 'Название доски';
    title.maxLength = 200;
    title.autofocus = true;
    openDialog(board ? 'Название доски' : 'Новая доска', node('div', 'cab-form', field('Название', title)), board ? 'Сохранить' : 'Создать', async () => {
      const name = title.value;
      const id = board?.id ?? createId();
      await store.save(draft => {
        const text = validateBoardTitle(draft.boards, name, id);
        const existing = draft.boards.find(item => item.id === id);
        if (existing) existing.title = text;
        else draft.boards.push({ id, title: text });
      });
      if (boardId !== id) closeTicket(false);
      boardId = id;
      page = 'board';
      paint();
    });
  }

  function showCard(card?: Card, initialStage: Stage = 'planned') {
    if (card) {
      const current = store.state.cards.find(item => item.id === card.id);
      if (current) showTicket(current);
      return;
    }
    const title = input('title');
    title.placeholder = 'Название карточки';
    title.maxLength = 200;
    title.autofocus = true;
    const description = textarea('description');
    description.maxLength = 32_000;
    const category = input('category');
    category.maxLength = 64;
    const progress = input('progress', '', 'number');
    progress.min = '0';
    progress.max = '100';
    progress.step = '1';
    const stage = select('stage', stages.map(key => [key, STATUSES[key]]), initialStage);
    const priority = select('priority', priorities.map(key => [key, PRIORITIES[key]]), 'normal');
    const board = select('boardId', boardOptions(store.state), page === 'board' ? boardId : '');
    const due = input('dueOn', '', 'date');
    const fields = node('div', 'cab-form',
      field('Название', title), field('Описание', description),
      node('div', 'cab-form-row', field('Категория', category), field('Прогресс, %', progress)), field('Приоритет', priority),
      field('Статус', stage), field('Доска', board), field('Срок', due));
    const dialog = openDialog('Новая карточка', fields, 'Создать', async () => {
      const name = title.value.trim();
      if (!name) throw new Error('Введите название карточки.');
      if (!progress.validity.valid) throw new Error('Введите целый процент от 0 до 100.');
      await mutate(draft => {
        draft.cards.push({
          id: createId(),
          title: name, description: description.value.trim(), priority: priority.value as Priority,
          stage: stage.value as Stage, boardId: board.value || null, dueOn: due.value,
          category: category.value.trim() || undefined, progress: progress.value === '' ? undefined : progress.valueAsNumber,
        });
      });
    });
    if (dialog) {
      dialog.classList.add('cab-ticket-create');
      dialog.dataset.stage = stage.value;
      stage.onchange = () => { dialog.dataset.stage = stage.value; };
    }
  }

  function showMove(card: Card) {
    const board = select('boardId', boardOptions(store.state), card.boardId ?? '');
    const stage = select('stage', stages.map(key => [key, STATUSES[key]]), card.stage);
    const before = select('beforeId', [['', 'В конец колонки']], '');
    function updatePositions() {
      const matches = store.state.cards.filter(item => item.id !== card.id
        && item.boardId === (board.value || null) && item.stage === stage.value);
      const options: [string, string][] = [['', 'В конец колонки'], ...matches.map((item): [string, string] => [item.id, 'Перед «' + item.title + '»'])];
      before.setOptions(options, '');
    }
    board.onchange = stage.onchange = updatePositions;
    updatePositions();
    openDialog('Переместить карточку',
      node('div', 'cab-form', node('p', 'cab-dialog-description', card.title),
        field('Доска', board), field('Статус', stage), field('Положение', before)), 'Переместить',
      async () => {
        await mutate(draft => moveCard(draft, card.id, board.value || null, stage.value as Stage, before.value || undefined));
      });
  }

  function showReportForm() {
    const title = input('title');
    title.placeholder = 'Название отчёта';
    title.maxLength = 200;
    title.autofocus = true;
    const html = textarea('html', '', 9);
    html.classList.add('cab-html-input');
    html.placeholder = '<h1>Отчёт</h1>';
    openDialog('Добавить HTML-отчёт', node('div', 'cab-form', field('Название', title), field('HTML', html)), 'Добавить', async () => {
      const report = makeReport(title.value, html.value);
      await store.save(draft => draft.reports.push(report));
      selectedReport = report.id;
      paint();
    });
  }

  paint();
}
