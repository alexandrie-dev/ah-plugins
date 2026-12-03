import { createSelect } from './select.js';
import {
  createId, PRIORITIES, recordTicketActivity, STATUSES, ticketLimits,
  type Board, type Card, type Priority, type Stage, type TicketEntry,
} from './workspace.js';
import styles from './ticket.css';

interface TicketPanelOptions {
  card: Card;
  boards(): Board[];
  showFailure(container: HTMLElement, error: unknown): void;
  close(): void;
  commit(update: (card: Card) => void): Promise<Card>;
}

type Child = HTMLElement | string | undefined;
type Tab = 'comments' | 'activity';

function node<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, ...children: Child[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  for (const child of children) if (child !== undefined) element.append(child);
  return element;
}

function icon(symbol: string, className = '') {
  const element = node('span', `cab-ticket-icon ${className}`, symbol);
  element.setAttribute('aria-hidden', 'true');
  return element;
}

function action(label: string, run: () => void, className = 'cab-ticket-button', symbol?: string) {
  const button = node('button', className, symbol === undefined ? label : icon(symbol));
  button.type = 'button';
  if (symbol !== undefined) {
    button.title = label;
    button.setAttribute('aria-label', label);
  }
  button.onclick = run;
  return button;
}

function namedSelect(label: string, value: string, choices: [string, string][]) {
  const select = createSelect(choices, value, 'cab-ticket-input');
  select.setAttribute('aria-label', label);
  return select;
}

function input(type: string, value = '', max?: number) {
  const control = node('input', 'cab-ticket-input');
  control.type = type;
  control.value = value;
  if (max !== undefined) control.maxLength = max;
  return control;
}

function textarea(value: string, max: number, rows: number) {
  const control = node('textarea', 'cab-ticket-input');
  control.value = value;
  control.maxLength = max;
  control.rows = rows;
  return control;
}

function field(label: string, control: HTMLElement) {
  return node('label', 'cab-ticket-field', node('span', '', label), control);
}

function stamp(iso: string, withTime = false) {
  const time = node('time', '', new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric', month: 'short', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : { year: 'numeric' }),
  }).format(new Date(iso.length === 10 ? iso + 'T12:00:00' : iso)));
  time.dateTime = iso;
  return time;
}

function avatar(name: string) {
  const initials = name.trim().split(/\s+/u).slice(0, 2).map(part => Array.from(part)[0]).join('').toLocaleUpperCase('ru');
  const chip = node('span', 'cab-ticket-avatar', initials);
  chip.title = name;
  chip.setAttribute('role', 'img');
  chip.setAttribute('aria-label', name);
  return chip;
}

function metadataRow(symbol: string, label: string, value?: HTMLElement) {
  return node('div', 'cab-ticket-meta-row',
    node('dt', '', icon(symbol), label),
    node('dd', '', value ?? node('span', 'cab-ticket-muted', '—')));
}

function lines(value: string) {
  return [...new Set(value.split('\n').map(item => item.trim()).filter(Boolean))];
}

export function createTicketPanel({ card, boards, close, commit, showFailure }: TicketPanelOptions): HTMLElement {
  const panel = node('aside', 'cab-ticket', node('style', '', styles));
  panel.setAttribute('aria-label', 'Карточка задачи');

  const sheet = node('div', 'cab-ticket-sheet');
  const notice = node('div', 'cab-ticket-notice');
  notice.setAttribute('aria-live', 'polite');
  panel.append(sheet, notice);

  let current = card;
  let saving = false;
  let editor: HTMLFormElement | undefined;
  let addingCheck = false;
  let checkDraft = '';
  let activeTab: Tab = 'comments';
  let commentDraft = '';

  function refresh(focus?: string) {
    render();
    if (focus) panel.querySelector<HTMLElement>(focus)?.focus();
  }

  function setSaving(value: boolean) {
    saving = value;
    if (value) panel.setAttribute('aria-busy', 'true');
    else panel.removeAttribute('aria-busy');
    for (const control of sheet.querySelectorAll<HTMLInputElement | HTMLButtonElement | HTMLSelectElement | HTMLTextAreaElement>('button,input,select,textarea')) {
      control.disabled = value;
    }
  }

  async function persist(update: (next: Card) => void, onSaved?: () => void, focus?: string) {
    if (saving) return;
    notice.textContent = '';
    setSaving(true);
    try {
      current = await commit(update);
      onSaved?.();
      setSaving(false);
      refresh(focus);
    } catch (error) {
      showFailure(notice, error);
      setSaving(false);
      for (const select of sheet.querySelectorAll<ReturnType<typeof createSelect>>('[data-saved]')) select.setValue(select.dataset.saved ?? '');
      for (const item of current.details?.checklist ?? []) {
        const check = sheet.querySelector<HTMLInputElement>(`[data-check-id="${item.id}"]`);
        if (check) check.checked = item.checked;
      }
      if (focus) sheet.querySelector<HTMLElement>(focus)?.focus();
    }
  }

  function startEdit() {
    if (saving || editor) return;
    editor = editForm();
    notice.textContent = '';
    refresh('.cab-ticket-edit-title');
  }

  function stopEdit() {
    editor = undefined;
    notice.textContent = '';
    refresh('.cab-ticket-options summary');
  }

  function headerControls() {
    const copy = action('Копировать ID карточки', () => {
      void (async () => {
        try {
          await navigator.clipboard.writeText(current.id);
          notice.textContent = 'ID карточки скопирован';
        } catch {
          notice.textContent = 'ID карточки ' + current.id;
        }
      })();
    }, 'cab-ticket-icon-button', '');
    copy.firstElementChild?.classList.add('cab-ticket-link');

    const options = node('details', 'cab-ticket-options');
    const summary = node('summary', 'cab-ticket-icon-button', icon('⋯'));
    summary.title = 'Действия с карточкой';
    summary.setAttribute('aria-label', 'Действия с карточкой');
    options.append(summary, node('div', 'cab-ticket-popover',
      action('Изменить карточку', startEdit, 'cab-ticket-menu-action')));
    const closeButton = action('Закрыть карточку', close, 'cab-ticket-icon-button', '×');
    return node('div', 'cab-ticket-toolbar', copy, options, closeButton);
  }

  function stateControls() {
    const priority = namedSelect('Приоритет', current.priority, Object.entries(PRIORITIES));
    const stage = namedSelect('Статус', current.stage, Object.entries(STATUSES));
    priority.dataset.saved = current.priority;
    stage.dataset.saved = current.stage;
    priority.onchange = () => {
      const value = priority.value as Priority;
      void persist(next => {
        if (next.priority === value) return;
        next.priority = value;
        recordTicketActivity(next, 'Приоритет изменён на «' + PRIORITIES[value] + '»');
      }, undefined, '[aria-label="Приоритет"]');
    };
    stage.onchange = () => {
      const value = stage.value as Stage;
      void persist(next => { next.stage = value; }, undefined, '[aria-label="Статус"]');
    };
    const flag = node('label', 'cab-ticket-select-chip cab-ticket-select-priority', icon('⚐'), priority);
    flag.dataset.priority = current.priority;
    const status = node('label', 'cab-ticket-select-chip', icon('', 'cab-ticket-status-dot'), stage);
    return node('div', 'cab-ticket-state', flag, status);
  }

  function detailsOverview() {
    const details = current.details;
    const people = details?.participants ?? [];
    const participants = node('div', 'cab-ticket-avatars', ...people.slice(0, 3).map(avatar),
      people.length > 3 ? node('span', 'cab-ticket-avatar-count', '+' + (people.length - 3)) : undefined);
    participants.title = people.join(', ');

    const tags = (details?.tags ?? []).map(tag => {
      const remove = action(tag + ' ×', () => {
        void persist(next => {
          const tags = next.details?.tags;
          if (tags?.includes(tag) && next.details) {
            next.details.tags = tags.filter(value => value !== tag);
            recordTicketActivity(next, 'Удалён тег «' + tag + '»');
          }
        });
      }, 'cab-ticket-tag');
      remove.setAttribute('aria-label', 'Удалить тег ' + tag);
      return remove;
    });

    return node('dl', 'cab-ticket-meta',
      metadataRow('▦', 'Дедлайн', current.dueOn ? stamp(current.dueOn) : undefined),
      metadataRow('♙', 'Ответственный', details?.assignee
        ? node('div', 'cab-ticket-person', avatar(details.assignee), node('span', '', details.assignee)) : undefined),
      metadataRow('♧', 'Участники', people.length ? participants : undefined),
      metadataRow('◇', 'Теги', tags.length ? node('div', 'cab-ticket-tags', ...tags) : undefined));
  }

  function overview() {
    const category = current.category ? node('div', 'cab-ticket-category',
      node('span', 'cab-ticket-category-pill', icon('◇'), node('span', '', current.category))) : undefined;
    return node('div', 'cab-ticket-overview', category,
      node('h2', 'cab-ticket-title', current.title),
      current.description ? node('p', 'cab-ticket-description', current.description) : undefined,
      stateControls(), detailsOverview());
  }

  function editForm() {
    const base = current;
    const title = input('text', base.title, 200);
    title.classList.add('cab-ticket-edit-title');
    title.required = true;
    const description = textarea(base.description, 32_000, 3);
    const category = input('text', base.category ?? '', 64);
    const progress = input('number', base.progress?.toString());
    progress.min = '0';
    progress.max = '100';
    progress.step = '1';
    const board = namedSelect('Доска', base.boardId ?? '', [['', 'Без доски'], ...boards().map(item => [item.id, item.title] as [string, string])]);
    const due = input('date', base.dueOn);
    const assignee = input('text', base.details?.assignee, ticketLimits.name);
    const people = textarea(base.details?.participants?.join('\n') ?? '', ticketLimits.participants * (ticketLimits.name + 1), 2);
    people.placeholder = 'По одному имени на строку';
    const tags = textarea(base.details?.tags?.join('\n') ?? '', ticketLimits.tags * (ticketLimits.tag + 1), 2);
    tags.placeholder = 'По одному тегу на строку';
    const submit = node('button', 'cab-ticket-button cab-ticket-submit', 'Сохранить');
    submit.type = 'submit';

    const form = node('form', 'cab-ticket-edit',
      field('Название', title), field('Описание', description),
      node('div', 'cab-ticket-fields-row', field('Категория', category), field('Прогресс, %', progress)),
      node('div', 'cab-ticket-fields-row', field('Доска', board), field('Дедлайн', due)),
      field('Ответственный', assignee), field('Участники', people), field('Теги', tags),
      node('div', 'cab-ticket-edit-actions', action('Отмена', stopEdit), submit));
    form.onsubmit = event => {
      event.preventDefault();
      const name = title.value.trim();
      if (!name) { title.focus(); notice.textContent = 'Введите название карточки.'; return; }
      const participants = lines(people.value);
      const tagList = lines(tags.value);
      if (participants.length > ticketLimits.participants || participants.some(item => item.length > ticketLimits.name)) {
        people.focus();
        notice.textContent = 'В списке участников до 30 имён по 100 символов.';
        return;
      }
      if (tagList.length > ticketLimits.tags || tagList.some(item => item.length > ticketLimits.tag)) {
        tags.focus();
        notice.textContent = 'В списке тегов до 30 значений по 48 символов.';
        return;
      }
      const next = {
        title: name, description: description.value.trim(), category: category.value.trim() || undefined,
        progress: progress.value === '' ? undefined : progress.valueAsNumber, boardId: board.value || null, dueOn: due.value,
      };
      const changes = (Object.keys(next) as (keyof typeof next)[]).filter(key => next[key] !== base[key]);
      const person = assignee.value.trim() || undefined;
      const assigneeChanged = person !== base.details?.assignee;
      const peopleChanged = participants.join('\n') !== (base.details?.participants ?? []).join('\n');
      const tagsChanged = tagList.join('\n') !== (base.details?.tags ?? []).join('\n');
      const metadataChanged = assigneeChanged || peopleChanged || tagsChanged;
      if (!changes.length && !metadataChanged) { stopEdit(); return; }
      void persist(target => {
        for (const key of changes) Object.assign(target, { [key]: next[key] });
        if (metadataChanged) {
          const details = target.details ??= {};
          if (assigneeChanged) details.assignee = person;
          if (peopleChanged) details.participants = participants;
          if (tagsChanged) details.tags = tagList;
        }
        if (metadataChanged || changes.some(key => key !== 'boardId')) recordTicketActivity(target, 'Изменены реквизиты карточки');
      }, () => { editor = undefined; }, '.cab-ticket-options summary');
    };
    return form;
  }

  function checklist() {
    const items = current.details?.checklist ?? [];
    const checkedCount = items.filter(item => item.checked).length;
    const percent = items.length ? Math.round(checkedCount * 100 / items.length) : 0;
    const add = action('Добавить пункт', () => {
      addingCheck = !addingCheck;
      refresh(addingCheck ? '.cab-ticket-add-check input' : '.cab-ticket-add-check-toggle');
    }, 'cab-ticket-icon-button cab-ticket-add-check-toggle', '+');
    const header = node('header', 'cab-ticket-check-head',
      node('h3', '', 'Чек-лист'),
      node('span', 'cab-ticket-count', checkedCount + '/' + items.length), add);
    const meter = node('progress', 'cab-ticket-meter');
    meter.max = 100;
    meter.value = percent;
    meter.setAttribute('aria-label', 'Выполнено в чек-листе');
    const list = node('ul', 'cab-ticket-checks');
    for (const item of items) {
      const check = input('checkbox');
      check.checked = item.checked;
      check.dataset.checkId = item.id;
      check.onchange = () => {
        const completed = check.checked;
        void persist(next => {
          const entry = next.details?.checklist?.find(candidate => candidate.id === item.id);
          if (!entry || entry.checked === completed) return;
          entry.checked = completed;
          recordTicketActivity(next, (completed ? 'Выполнен пункт «' : 'Возвращён пункт «') + entry.text.slice(0, 260) + '»');
        }, undefined, `[data-check-id="${item.id}"]`);
      };

      const options = node('details', 'cab-ticket-options cab-ticket-check-options');
      const summary = node('summary', 'cab-ticket-icon-button', icon('⋮'));
      summary.setAttribute('aria-label', 'Действия с пунктом');
      options.append(summary, node('div', 'cab-ticket-popover', action('Удалить пункт', () => {
        void persist(next => {
          const existing = next.details?.checklist;
          if (!existing?.some(candidate => candidate.id === item.id) || !next.details) return;
          next.details.checklist = existing.filter(candidate => candidate.id !== item.id);
          recordTicketActivity(next, 'Удалён пункт «' + item.text.slice(0, 260) + '»');
        }, undefined, '.cab-ticket-add-check-toggle');
      }, 'cab-ticket-menu-action')));
      list.append(node('li', '', node('label', 'cab-ticket-check-label', check, node('span', '', item.text)), options));
    }
    let editor;
    if (addingCheck) {
      const title = input('text', checkDraft, ticketLimits.check);
      title.setAttribute('aria-label', 'Название пункта');
      title.placeholder = 'Новый пункт';
      title.required = true;
      title.oninput = () => { checkDraft = title.value; };
      const submit = node('button', 'cab-ticket-button', 'Добавить');
      submit.type = 'submit';
      editor = node('form', 'cab-ticket-add-check', title, submit);
      editor.onsubmit = event => {
        event.preventDefault();
        const text = title.value.trim();
        if (!text) return;
        void persist(next => {
          const details = next.details ??= {};
          const checklist = details.checklist ??= [];
          if (checklist.length >= ticketLimits.checklist) throw new Error('В чек-листе может быть до 100 пунктов.');
          checklist.push({ id: createId(), text, checked: false });
          recordTicketActivity(next, 'Добавлен пункт «' + text.slice(0, 260) + '»');
        }, () => { addingCheck = false; checkDraft = ''; }, '.cab-ticket-add-check-toggle');
      };
    }
    return node('section', 'cab-ticket-checklist', header,
      node('div', 'cab-ticket-check-progress', meter, node('span', '', percent + '%')),
      list, editor);
  }

  function entryList(items: TicketEntry[], tab: Tab) {
    if (!items.length) return tab === 'activity' ? node('p', 'cab-ticket-empty-log', 'Изменений пока нет.') : undefined;
    const list = node('ol', 'cab-ticket-log');
    for (const item of [...items].reverse()) {
      const comment = tab === 'comments';
      list.append(node('li', comment ? 'cab-ticket-comment-entry' : 'cab-ticket-activity-entry',
        comment ? avatar('Вы') : icon('◉'),
        node('div', 'cab-ticket-entry-content',
          node('div', 'cab-ticket-entry-byline', comment ? node('strong', '', 'Вы') : undefined, stamp(item.createdAt, true)),
          node('p', '', item.text))));
    }
    return list;
  }

  function composer() {
    const text = textarea(commentDraft, ticketLimits.comment, 1);
    text.placeholder = 'Написать комментарий…';
    text.setAttribute('aria-label', 'Написать комментарий');
    text.oninput = () => { commentDraft = text.value; };
    const send = node('button', 'cab-ticket-icon-button cab-ticket-send', icon('➤'));
    send.type = 'submit';
    send.title = 'Отправить комментарий';
    send.setAttribute('aria-label', 'Отправить комментарий');
    const form = node('form', 'cab-ticket-compose',
      avatar('Вы'), node('div', 'cab-ticket-compose-field', text, send));
    form.onsubmit = event => {
      event.preventDefault();
      const content = text.value.trim();
      if (!content) { text.focus(); return; }
      void persist(next => {
        const details = next.details ??= {};
        const comments = details.comments ??= [];
        if (comments.length >= ticketLimits.comments) throw new Error('У карточки может быть до 300 комментариев.');
        comments.push({ id: createId(), text: content, createdAt: new Date().toISOString() });
        recordTicketActivity(next, 'Добавлен комментарий');
      }, () => { commentDraft = ''; }, '[aria-label="Написать комментарий"]');
    };
    text.onkeydown = event => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        form.requestSubmit();
      }
    };
    return form;
  }

  function conversation() {
    const comments = current.details?.comments ?? [];
    const choices = [
      ['comments', 'Комментарии', '⬡'],
      ['activity', 'Активность', '〽'],
    ] as const;
    const tabs = node('div', 'cab-ticket-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Обсуждение карточки');
    for (const [tab, label, symbol] of choices) {
      const button = action(label, () => {
        activeTab = tab;
        refresh(`[data-ticket-tab="${tab}"]`);
      }, 'cab-ticket-tab');
      button.replaceChildren(icon(symbol), node('span', '', label));
      if (tab === 'comments') button.append(node('span', 'cab-ticket-comments-count', String(comments.length)));
      button.dataset.ticketTab = tab;
      button.id = `ticket-${current.id}-${tab}`;
      button.setAttribute('aria-controls', `ticket-${current.id}-conversation`);
      button.setAttribute('aria-selected', String(tab === activeTab));
      button.setAttribute('role', 'tab');
      button.tabIndex = tab === activeTab ? 0 : -1;
      button.onkeydown = event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 'comments' : event.key === 'End' ? 'activity' : tab === 'comments' ? 'activity' : 'comments';
        activeTab = next;
        refresh(`[data-ticket-tab="${next}"]`);
      };
      tabs.append(button);
    }
    const contents = node('div', 'cab-ticket-conversation-body',
      activeTab === 'comments' ? composer() : undefined,
      entryList(activeTab === 'comments' ? comments : current.details?.activity ?? [], activeTab));
    contents.setAttribute('role', 'tabpanel');
    contents.id = `ticket-${current.id}-conversation`;
    contents.setAttribute('aria-labelledby', `ticket-${current.id}-${activeTab}`);
    return node('section', 'cab-ticket-conversation', tabs, contents);
  }

  function render() {
    panel.dataset.stage = current.stage;
    const focused = document.activeElement;
    sheet.replaceChildren(headerControls(), editor ?? overview(), checklist(), conversation());
    if (focused instanceof HTMLElement && editor?.contains(focused)) focused.focus({ preventScroll: true });
  }

  panel.onkeydown = event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    if (saving) return;
    const menu = sheet.querySelector<HTMLDetailsElement>('details[open]');
    if (menu) {
      menu.open = false;
      menu.querySelector('summary')?.focus();
    } else if (editor) stopEdit();
    else if (addingCheck) {
      addingCheck = false;
      refresh('.cab-ticket-add-check-toggle');
    } else close();
  };
  panel.addEventListener('cabinet-ticket-sync', event => {
    const next = (event as CustomEvent<Card>).detail;
    if (next?.id !== current.id || next === current || saving) return;
    current = next;
    refresh();
  });
  render();
  return panel;
}
