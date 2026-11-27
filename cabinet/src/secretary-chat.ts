import { renderWeeklyOverview } from './overview-html.js';
import { parseSecretaryReply, prepareSecretaryChanges, secretaryInstructions } from './secretary-edits.js';
import type { Workspace } from './workspace.js';

interface Request {
  message: string;
  instructions: string;
  context: Record<string, unknown>;
}

export interface WorkspaceSdk {
  secretary?: { propose(request: Request): Promise<string> };
}

interface Snapshot {
  workspace: Workspace;
  weeklyMarkup: string;
}

interface ChatOptions {
  sdk?: WorkspaceSdk;
  snapshot(): Snapshot;
  selection(): { screen: string; boardId: string; initiativeId: string };
  apply(next: Snapshot): void;
  onClose(): void;
}

interface Proposal {
  base: string;
  next?: ReturnType<typeof prepareSecretaryChanges>;
  previewReport?: boolean;
  status?: string;
}

interface Message {
  role: 'user' | 'assistant';
  text: string;
  proposal?: Proposal;
}

const encoder = new TextEncoder();
const suggestions = [
  'Что требует моего внимания сегодня?',
  'Подготовь обзор недели по текущим задачам и запускам.',
  'Предложи порядок инициатив на выбранной доске.',
];

const css = `
  .cabinet-secretary {
    position: fixed;
    z-index: 4;
    inset: 12px 12px 12px auto;
    width: min(358px, calc(100vw - 24px));
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    overflow: hidden;
    background: #181a21;
    border: 1px solid #ffffff24;
    border-radius: 19px;
    box-shadow: 0 16px 50px #0007, inset 0 1px #ffffff08;
    color: #f0f2f6;
    font: inherit;
    color-scheme: dark;
  }
  .cabinet-secretary[hidden], .cabinet-secretary [hidden] { display: none; }
  .cabinet-secretary * { box-sizing: border-box; }
  .cabinet-secretary header {
    display: grid;
    grid-template-columns: 35px minmax(0, 1fr) 30px;
    gap: 10px;
    align-items: center;
    padding: 14px 15px;
    border-bottom: 1px solid #ffffff14;
  }
  .cabinet-secretary h2, .cabinet-secretary p { margin: 0; }
  .cabinet-secretary h2 { font-size: 15px; font-weight: 700; line-height: 1.3; }
  .cabinet-secretary .secretary-avatar {
    display: grid;
    place-items: center;
    width: 35px;
    height: 35px;
    border: 1px solid #a8c0f22e;
    background: #2c3a55;
    color: #cadcff;
    border-radius: 11px;
    font-size: 19px;
  }
  .cabinet-secretary button, .cabinet-secretary textarea { font: inherit; }
  .cabinet-secretary button {
    padding: 6px 10px;
    border: 1px solid #ffffff1c;
    border-radius: 8px;
    background: #ffffff08;
    color: inherit;
    cursor: pointer;
  }
  .cabinet-secretary button:hover { background: #ffffff15; }
  .cabinet-secretary button:disabled { opacity: .48; cursor: default; }
  .cabinet-secretary :is(button,textarea,summary):focus-visible {
    outline: 2px solid #a2beff;
    outline-offset: 2px;
  }
  .cabinet-secretary .secretary-close {
    width: 30px; height: 30px; padding: 0; font-size: 19px; color: #bfc6d5;
  }
  .cabinet-secretary .secretary-caption { color: #a9afbe; font-size: 11px; line-height: 1.45; }
  .cabinet-secretary .secretary-thread {
    padding: 15px;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
    min-height: 0;
    overflow: auto;
    overscroll-behavior: contain;
  }
  .cabinet-secretary .secretary-intro { padding: 5px 0; font-size: 13px; line-height: 1.55; color: #c8cdd8; }
  .cabinet-secretary .secretary-suggestions { display: grid; gap: 6px; }
  .cabinet-secretary .secretary-suggestions button { text-align: left; font-size: 12px; color: #c9d7f2; }
  .cabinet-secretary .secretary-message {
    padding: 9px 11px;
    border-radius: 11px;
    background: #252a35;
    color: #ecf0f8;
    font-size: 13px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .cabinet-secretary .secretary-user { align-self: flex-end; max-width: 92%; background: #2b3b58; }
  .cabinet-secretary .secretary-proposal {
    margin-top: 8px;
    padding: 10px;
    border: 1px solid #adcbff31;
    border-radius: 9px;
    background: #141720;
    white-space: normal;
  }
  .cabinet-secretary .secretary-proposal ul {
    max-height: 180px;
    overflow: auto;
    margin: 6px 0 10px;
    padding-left: 17px;
    color: #c7d0e2;
    font-size: 12px;
  }
  .cabinet-secretary .secretary-proposal li + li { margin-top: 4px; }
  .cabinet-secretary .secretary-proposal summary { color: #b4cbfb; cursor: pointer; margin: 5px 0; }
  .cabinet-secretary .secretary-actions { display: flex; gap: 7px; flex-wrap: wrap; }
  .cabinet-secretary .secretary-primary { background: #c2d4fc; color: #162036; border-color: transparent; font-weight: 650; }
  .cabinet-secretary .secretary-primary:hover { background: #dae7ff; }
  .cabinet-secretary form { display: grid; gap: 8px; padding: 12px 15px; border-top: 1px solid #ffffff14; }
  .cabinet-secretary textarea {
    display: block;
    width: 100%;
    min-height: 58px;
    max-height: 150px;
    padding: 8px 10px;
    border-radius: 10px;
    border: 1px solid #ffffff27;
    background: #111319;
    color: inherit;
    resize: vertical;
    font-size: 13px;
  }
  .cabinet-secretary .secretary-footer { display: flex; gap: 8px; align-items: center; justify-content: space-between; }
  .cabinet-secretary .secretary-footer button { flex-shrink: 0; font-size: 12px; }
  .cabinet-secretary .secretary-error { color: #ffb3b9; font-size: 12px; overflow-wrap: anywhere; }
`;

function item<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, ...children: (Node | string)[]) {
  const element = document.createElement(tag);
  element.className = className;
  element.append(...children);
  return element;
}

function action(label: string, run: () => void, className = '') {
  const button = item('button', className, label);
  button.type = 'button';
  button.addEventListener('click', run);
  return button;
}

export function createSecretaryChat(options: ChatOptions) {
  const assistant = options.sdk?.secretary;
  const available = typeof assistant?.propose === 'function';
  const messages: Message[] = [];
  let busy = false;
  const sheet = item('style', '', css);
  const avatar = item('div', 'secretary-avatar', '✦');
  avatar.setAttribute('aria-hidden', 'true');
  const title = item('h2', '', 'Секретарь');
  title.id = 'cabinet-secretary-title';
  const close = action('×', options.onClose, 'secretary-close');
  close.setAttribute('aria-label', 'Закрыть секретаря');
  const thread = item('div', 'secretary-thread');
  thread.setAttribute('role', 'log');
  thread.setAttribute('aria-label', 'Переписка с секретарём');
  const error = item('p', 'secretary-error');
  error.setAttribute('role', 'alert');
  error.hidden = true;
  const input = item('textarea', '');
  input.placeholder = 'Поручение секретарю…';
  input.setAttribute('aria-label', 'Поручение секретарю');
  input.maxLength = 4096;
  input.disabled = !available;
  const send = item('button', 'secretary-primary', 'Отправить');
  send.type = 'submit';
  const form = item('form', '', error, input,
    item('div', 'secretary-footer', item('p', 'secretary-caption', 'Запрос и данные кабинета получит модель HoH.'), send));
  const panel = item('aside', 'cabinet-secretary',
    item('header', '', avatar, item('div', '', title, item('p', 'secretary-caption',
      available ? 'Модель из настроек HoH' : 'Подключение недоступно')), close), thread, form);
  panel.id = 'cabinet-secretary';
  panel.setAttribute('aria-labelledby', title.id);
  panel.hidden = true;

  function showError(message: string) {
    error.textContent = message;
    error.hidden = !message;
  }

  function finish(proposal: Proposal, status: string) {
    proposal.next = undefined;
    proposal.status = status;
    render();
    (available ? input : close).focus();
  }

  function proposalCard(proposal: Proposal) {
    const card = item('div', 'secretary-proposal');
    const next = proposal.next;
    if (!next) {
      card.append(item('p', 'secretary-caption', proposal.status ?? 'Предпросмотр закрыт.'));
      return card;
    }
    const changes = item('ul', '', ...next.descriptions.map((line) => item('li', '', line)));
    card.append(item('strong', '', 'Предлагаемые правки'), changes);
    if (proposal.previewReport) {
      card.append(item('details', '', item('summary', '', 'Предпросмотр обзора недели'),
        renderWeeklyOverview(next.weeklyMarkup, 320)));
    }
    const apply = action('Применить', () => {
      if (JSON.stringify(options.snapshot()) !== proposal.base) {
        finish(proposal, 'Кабинет изменился после запроса. Попросите секретаря обновить правки.');
        return;
      }
      options.apply(next);
      finish(proposal, 'Правки применены.');
    }, 'secretary-primary');
    card.append(item('div', 'secretary-actions', apply, action('Отклонить', () => finish(proposal, 'Правки отклонены.'))));
    return card;
  }

  function render() {
    if (!messages.length && !busy) {
      const intro = available
        ? 'Попросите разобрать текущие дела или подготовить правки в любой вкладке. Правки можно просмотреть перед применением.'
        : 'Для чата нужна версия HoH с поддержкой секретаря в Workspace.';
      thread.replaceChildren(item('p', 'secretary-intro', intro));
      if (available) thread.append(item('div', 'secretary-suggestions', ...suggestions.map((suggestion) =>
        action(suggestion, () => { input.value = suggestion; updateSend(); input.focus(); }))));
    } else {
      thread.replaceChildren(...messages.map((message) => {
        const bubble = item('div', `secretary-message secretary-${message.role}`,
          item('p', 'secretary-caption', message.role === 'user' ? 'Вы' : 'Секретарь'), message.text);
        if (message.proposal) bubble.append(proposalCard(message.proposal));
        return bubble;
      }));
      if (busy) thread.append(item('p', 'secretary-caption', 'Секретарь готовит ответ…'));
      thread.scrollTop = thread.scrollHeight;
    }
    updateSend();
  }

  function updateSend() {
    send.disabled = !available || busy || !input.value.trim();
    send.textContent = busy ? 'Отправлено' : 'Отправить';
  }

  async function submit() {
    const message = input.value.trim();
    if (!assistant || !available || busy || !message) return;
    showError('');
    if (encoder.encode(message).length > 4096) {
      showError('Сократите поручение и отправьте снова.');
      return;
    }
    const base = JSON.stringify(options.snapshot());
    const snapshot = JSON.parse(base) as Snapshot;
    const request: Request = {
      message, instructions: secretaryInstructions,
      context: {
        ...snapshot, ...options.selection(),
        history: messages.slice(-8).map(({ role, text }) => ({ role, text: text.slice(0, 2400) })),
      },
    };
    if (encoder.encode(JSON.stringify({ id: 0xffff_ffff, params: request })).length > 128 * 1024) {
      showError('Кабинет превышает размер запроса к секретарю.');
      return;
    }
    messages.push({ role: 'user', text: message });
    busy = true;
    input.value = '';
    render();
    try {
      const result = await assistant.propose(request);
      const reply = parseSecretaryReply(result);
      let proposal: Proposal | undefined;
      if (reply.changes.length > 0) {
        try {
          const next = prepareSecretaryChanges(snapshot, reply.changes);
          if (next.descriptions.length > 0) {
            proposal = { base, next, previewReport: next.weeklyMarkup !== snapshot.weeklyMarkup };
          }
        } catch (cause) {
          const issue = cause instanceof Error ? cause.message : 'Проверьте данные и повторите запрос.';
          proposal = { base, status: `Не удалось подготовить правки. ${issue}` };
        }
      }
      messages.push({ role: 'assistant', text: reply.reply, proposal });
      if (messages.length > 24) messages.splice(0, messages.length - 24);
    } catch (cause) {
      messages.pop();
      if (!input.value.trim()) input.value = message;
      const issue = cause instanceof Error ? cause.message : 'Повторите запрос.';
      showError(`Секретарь не ответил. ${issue}`);
    } finally {
      busy = false;
      render();
    }
  }

  form.addEventListener('submit', (event) => { event.preventDefault(); void submit(); });
  input.addEventListener('input', updateSend);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.defaultPrevented) options.onClose();
  });
  render();
  return {
    elements: [sheet, panel] as const,
    setOpen(open: boolean) {
      panel.hidden = !open;
      if (open) (available ? input : close).focus();
    },
  };
}
