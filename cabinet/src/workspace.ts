export const STATUSES = {
  planned: 'В планах',
  working: 'В работе',
  review: 'На проверке',
  done: 'Готово',
} as const;

export const PRIORITIES = {
  low: 'Низкий',
  normal: 'Обычный',
  high: 'Высокий',
  urgent: 'Срочно',
} as const;

export type Stage = keyof typeof STATUSES;
export type Priority = keyof typeof PRIORITIES;

export interface Board {
  id: string;
  title: string;
}

export interface TicketCheck {
  id: string;
  text: string;
  checked: boolean;
}

export interface TicketEntry {
  id: string;
  text: string;
  createdAt: string;
}

export interface TicketDetails {
  assignee?: string;
  participants?: string[];
  tags?: string[];
  checklist?: TicketCheck[];
  comments?: TicketEntry[];
  activity?: TicketEntry[];
}

export interface Card {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  stage: Stage;
  boardId: string | null;
  dueOn: string;
  category?: string;
  progress?: number;
  details?: TicketDetails;
}

export interface Report {
  id: string;
  title: string;
  html: string;
  createdAt: string;
}

export interface Workspace {
  formatVersion: 1;
  boards: Board[];
  cards: Card[];
  reports: Report[];
  homeReportId?: string;
}

export interface WorkspaceStorage {
  load(): Promise<{ revision: string | null; data: string | null }>;
  save(input: { revision: string | null; data: string }): Promise<{ revision: string }>;
}

export interface WorkspaceStore {
  readonly state: Workspace;
  readonly revision: string | null;
  reload(): Promise<void>;
  save(update: (draft: Workspace) => void): Promise<Workspace>;
}

const encoder = new TextEncoder();
const MAX_REPORT_BYTES = 2 * 1024 * 1024;
const MAX_WORKSPACE_BYTES = 8 * 1024 * 1024;
const idPattern = /^[a-z0-9][a-z0-9-]{0,95}$/;

export const ticketLimits = {
  name: 100,
  participants: 30,
  tag: 48,
  tags: 30,
  check: 300,
  checklist: 100,
  comment: 2_000,
  comments: 300,
  activity: 200,
} as const;

export function createId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

export function emptyWorkspace(): Workspace {
  return { formatVersion: 1, boards: [{ id: 'main', title: 'Продукт' }], cards: [], reports: [] };
}

export function validateBoardTitle(boards: Board[], title: string, id?: string): string {
  const name = title.trim();
  if (!validText(name, 200)) throw new Error('Укажите название доски до 200 символов.');
  if (boards.some(board => board.id !== id && board.title.trim().toLocaleLowerCase('ru') === name.toLocaleLowerCase('ru'))) {
    throw new Error(`Доска «${name}» уже есть.`);
  }
  return name;
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validId(value: unknown): value is string {
  return typeof value === 'string' && idPattern.test(value);
}

function validText(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length <= max && value.trim().length > 0;
}

function validDueDate(value: unknown): value is string {
  if (value === '') return true;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function makeReport(title: string, html: string): Report {
  if (!validText(title, 200)) throw new Error('Укажите название отчёта до 200 символов.');
  if (!html.trim()) throw new Error('Добавьте HTML отчёта.');
  if (encoder.encode(html).byteLength > MAX_REPORT_BYTES) throw new Error('Отчёт должен быть не больше 2 МБ.');
  return { id: createId(), title: title.trim(), html, createdAt: new Date().toISOString() };
}

function optionalList(value: unknown, limit: number, valid: (value: unknown) => boolean): boolean {
  return value === undefined || (Array.isArray(value) && value.length <= limit && value.every(valid));
}

function ticketEntries(value: unknown, count: number, length: number, valid: (value: Record<string, unknown>) => boolean): boolean {
  const ids = new Set<string>();
  return optionalList(value, count, entry => {
    if (!object(entry) || !validId(entry.id) || ids.has(entry.id) || !validText(entry.text, length) || !valid(entry)) return false;
    ids.add(entry.id);
    return true;
  });
}

function ticketDetails(value: unknown): boolean {
  const validTime = ({ createdAt }: Record<string, unknown>) =>
    typeof createdAt === 'string' && createdAt.length <= 64 && Number.isFinite(Date.parse(createdAt));
  return value === undefined || (object(value) &&
    (value.assignee === undefined || validText(value.assignee, ticketLimits.name)) &&
    optionalList(value.participants, ticketLimits.participants, name => validText(name, ticketLimits.name)) &&
    optionalList(value.tags, ticketLimits.tags, tag => validText(tag, ticketLimits.tag)) &&
    ticketEntries(value.checklist, ticketLimits.checklist, ticketLimits.check, entry => typeof entry.checked === 'boolean') &&
    ticketEntries(value.comments, ticketLimits.comments, ticketLimits.comment, validTime) &&
    ticketEntries(value.activity, ticketLimits.activity, ticketLimits.check, validTime));
}

export function parseWorkspace(data: string): Workspace {
  if (encoder.encode(data).byteLength > MAX_WORKSPACE_BYTES) {
    throw new Error('Достигнут лимит хранилища кабинета в 8 МБ.');
  }
  const value: unknown = JSON.parse(data);
  if (!object(value) || value.formatVersion !== 1 || !Array.isArray(value.boards) || !value.boards.length ||
      !Array.isArray(value.cards) || !Array.isArray(value.reports)) {
    throw new Error('Данные кабинета имеют неизвестный формат.');
  }
  const ids = new Set<string>();
  const boardIds = new Set<string>();
  function register(entry: unknown, label: string): Record<string, unknown> {
    if (!object(entry) || !validId(entry.id) || !validText(entry.title, 200) || ids.has(entry.id)) {
      throw new Error(`Проверьте название и идентификатор записи «${label}».`);
    }
    ids.add(entry.id);
    return entry;
  }
  for (const board of value.boards) {
    const entry = register(board, 'Доска');
    boardIds.add(entry.id as string);
  }
  for (const card of value.cards) {
    const entry = register(card, 'Карточка');
    if (typeof entry.description !== 'string' || entry.description.length > 32_000 ||
        typeof entry.priority !== 'string' || !Object.hasOwn(PRIORITIES, entry.priority) ||
        typeof entry.stage !== 'string' || !Object.hasOwn(STATUSES, entry.stage) ||
        !validDueDate(entry.dueOn) ||
        (entry.category !== undefined && (
          typeof entry.category !== 'string' || entry.category.length > 64
        )) ||
        (entry.progress !== undefined && (
          typeof entry.progress !== 'number' || !Number.isInteger(entry.progress) || entry.progress < 0 || entry.progress > 100
        )) ||
        (entry.boardId !== null && (!validId(entry.boardId) || !boardIds.has(entry.boardId))) ||
        !ticketDetails(entry.details)) {
      throw new Error(`Проверьте свойства карточки «${entry.title}».`);
    }
  }
  for (const report of value.reports) {
    const entry = register(report, 'Отчёт');
    if (typeof entry.html !== 'string' || !entry.html.trim() ||
        encoder.encode(entry.html).byteLength > MAX_REPORT_BYTES ||
        typeof entry.createdAt !== 'string' || !Number.isFinite(Date.parse(entry.createdAt))) {
      throw new Error(`Проверьте HTML отчёта «${entry.title}».`);
    }
  }
  if (value.homeReportId !== undefined && (
    !validId(value.homeReportId) || !value.reports.some(report => report.id === value.homeReportId)
  )) {
    throw new Error('Дашборд для главной должен быть в архиве отчётов.');
  }
  return value as unknown as Workspace;
}

export function recordTicketActivity(card: Card, text: string): void {
  const details = card.details ??= {};
  const activity = details.activity ??= [];
  activity.push({ id: createId(), text, createdAt: new Date().toISOString() });
  if (activity.length > ticketLimits.activity) activity.shift();
}

export function moveCard(workspace: Workspace, id: string, boardId: string | null, stage: Stage, beforeId?: string): void {
  const index = workspace.cards.findIndex(card => card.id === id);
  if (index === -1) throw new Error('Карточка уже удалена.');
  if (id === beforeId) return;
  const [card] = workspace.cards.splice(index, 1);
  if (card.boardId !== boardId) {
    const board = workspace.boards.find(candidate => candidate.id === boardId);
    const label = board ? `Перенос на доску «${board.title}»` : 'Карточка снята с доски';
    recordTicketActivity(card, stage === card.stage ? label : `${label} · ${STATUSES[stage]}`);
  } else if (card.stage !== stage) {
    recordTicketActivity(card, `Статус изменён на «${STATUSES[stage]}»`);
  }
  card.boardId = boardId;
  card.stage = stage;
  const target = workspace.cards.findIndex(candidate =>
    candidate.id === beforeId && candidate.boardId === boardId && candidate.stage === stage,
  );
  workspace.cards.splice(target === -1 ? workspace.cards.length : target, 0, card);
}

export async function loadWorkspace(storage: WorkspaceStorage | undefined): Promise<WorkspaceStore> {
  if (!storage) throw new Error('Для хранения данных кабинета нужен HoH с Workspace UI SDK v6.');
  let { revision, data } = await storage.load();
  let state = data === null ? emptyWorkspace() : parseWorkspace(data);
  let pending = Promise.resolve();
  let reloading: Promise<void> | undefined;
  function enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = pending.then(operation);
    pending = result.then(() => {}, () => {});
    return result;
  }
  return {
    get state() { return state; },
    get revision() { return revision; },
    reload() {
      reloading ??= enqueue(async () => {
        const latest = await storage.load();
        const checked = latest.data === null ? emptyWorkspace() : parseWorkspace(latest.data);
        state = checked;
        revision = latest.revision;
      }).finally(() => { reloading = undefined; });
      return reloading;
    },
    save(update) {
      if (reloading) return Promise.reject(new Error('Идёт загрузка актуальных данных.'));
      return enqueue(async () => {
        const draft = structuredClone(state);
        update(draft);
        const payload = JSON.stringify(draft);
        if (payload === JSON.stringify(state)) return state;
        const checked = parseWorkspace(payload);
        ({ revision } = await storage.save({ revision, data: payload }));
        state = checked;
        return state;
      });
    },
  };
}
