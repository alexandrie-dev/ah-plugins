import { parseSecretaryReply, prepareSecretaryChanges, secretaryInstructions } from './secretary-edits.js';
import type { Workspace } from './workspace.js';

type Request = {
  revision: string;
  instructions: string;
  context: Record<string, unknown>;
};

export interface WorkspaceSdk {
  secretary?: {
    openChat(request: Request): Promise<void>;
    getProposal(): Promise<string | null>;
  };
}

type Snapshot = { workspace: Workspace; weeklyMarkup: string };
type Selection = { screen: string; boardId: string; initiativeId: string };

export function connectSecretaryChat(
  sdk: WorkspaceSdk | undefined,
  snapshot: () => Snapshot,
  selection: () => Selection,
) {
  let active: { base: string; revision: string } | undefined;

  function client() {
    const secretary = sdk?.secretary;
    if (typeof secretary?.openChat !== 'function' || typeof secretary.getProposal !== 'function') {
      throw new Error('Для чата секретаря нужна версия HoH с Workspace UI SDK v5.');
    }
    return secretary;
  }

  return {
    hasContext: () => Boolean(active),
    async open() {
      const secretary = client();
      const base = JSON.stringify(snapshot());
      const selectedContext = active?.base === base ? active : {
        base,
        revision: Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join(''),
      };
      const context = JSON.parse(base) as Snapshot;
      await secretary.openChat({
        revision: selectedContext.revision,
        instructions: secretaryInstructions,
        context: { ...context, ...selection() },
      });
      active = selectedContext;
    },
    async readProposal() {
      const secretary = client();
      const context = active;
      if (!context) throw new Error('Откройте секретаря из кабинета и попросите подготовить правки.');
      const isCurrent = () => active === context && JSON.stringify(snapshot()) === context.base;
      if (!isCurrent()) throw new Error('Кабинет изменился. Откройте чат из кабинета и запросите правки заново.');
      const raw = await secretary.getProposal();
      if (raw === null) return null;
      const proposal: unknown = JSON.parse(raw);
      if (!proposal || typeof proposal !== 'object' || Array.isArray(proposal)) {
        throw new Error('Предложение секретаря не удалось прочитать.');
      }
      const { revision, ...body } = proposal as Record<string, unknown>;
      if (revision !== context.revision || !isCurrent()) {
        throw new Error('Кабинет изменился. Откройте чат из кабинета и запросите правки заново.');
      }
      const parsed = parseSecretaryReply(JSON.stringify(body));
      const previous = JSON.parse(context.base) as Snapshot;
      const next = prepareSecretaryChanges(previous, parsed.changes);
      return next.descriptions.length ? {
        reply: parsed.reply, next, isCurrent, previewReport: next.weeklyMarkup !== previous.weeklyMarkup,
      } : null;
    },
  };
}
