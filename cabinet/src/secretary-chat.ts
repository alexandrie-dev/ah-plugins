import { prepareSecretaryProposal, secretaryInstructions } from './secretary-edits.js';
import { createId, type Workspace, type WorkspaceStorage } from './workspace.js';

export interface PreviewBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WorkspaceSdk {
  appearance?: {
    useHostBackground(): Promise<void>;
  };
  secretary?: {
    openChat(request: { revision: string; instructions: string; context: Record<string, unknown> }): Promise<void>;
    getProposal(): Promise<string | null>;
  };
  storage?: WorkspaceStorage;
  reportPreview?: {
    open(request: { html: string; bounds: PreviewBounds }): Promise<void>;
    resize(bounds: PreviewBounds | null): void;
    close(): void;
  };
}

type Selection = { page: string; boardId: string | null; cardId?: string };

const encoder = new TextEncoder();
const CONTEXT_BYTES = 120 * 1024;

function chatContext(state: Workspace, selected: Selection) {
  const reports = state.reports.map(({ id, title, createdAt }) => ({ id, title, createdAt }));
  const cardSummaries = state.cards.map(({ details: _details, ...card }) => card);
  const workspace = { boards: state.boards, cards: cardSummaries, reports, homeReportId: state.homeReportId };
  const context = { ...selected, workspace };
  if (encoder.encode(JSON.stringify(context)).byteLength <= CONTEXT_BYTES) return context;

  let remaining = CONTEXT_BYTES - 1024;
  function take<T>(entries: T[], budget: number): T[] {
    const result: T[] = [];
    for (const entry of entries) {
      const bytes = encoder.encode(JSON.stringify(entry)).byteLength + 1;
      if (bytes > budget) continue;
      budget -= bytes;
      remaining -= bytes;
      result.push(entry);
    }
    return result;
  }
  const boards = take([
    ...state.boards.filter(board => board.id === selected.boardId),
    ...state.boards.filter(board => board.id !== selected.boardId),
  ], 16 * 1024);
  const reportList = take([
    ...reports.filter(report => report.id === state.homeReportId),
    ...reports.filter(report => report.id !== state.homeReportId),
  ], 16 * 1024);
  const cards = take([
    ...cardSummaries.filter(card => card.id === selected.cardId),
    ...cardSummaries.filter(card => card.id !== selected.cardId && card.boardId === selected.boardId),
    ...cardSummaries.filter(card => card.id !== selected.cardId && card.boardId !== selected.boardId),
  ].map(card => ({ ...card, description: card.description.slice(0, 1800) })), remaining);
  return { ...selected, workspace: { ...workspace, boards, cards, reports: reportList }, truncated: true };
}

export function connectSecretaryChat(sdk: WorkspaceSdk | undefined, snapshot: () => Workspace, selection: () => Selection) {
  let active: { state: Workspace; revision: string } | undefined;

  function client() {
    const secretary = sdk?.secretary;
    if (typeof secretary?.openChat !== 'function' || typeof secretary.getProposal !== 'function') {
      throw new Error('Для чата секретаря нужен Workspace UI SDK.');
    }
    return secretary;
  }

  return {
    hasContext: () => Boolean(active),
    async open() {
      const secretary = client();
      const state = snapshot();
      const selected = active?.state === state ? active : { state, revision: createId() };
      await secretary.openChat({
        revision: selected.revision,
        instructions: secretaryInstructions,
        context: chatContext(state, selection()),
      });
      active = selected;
    },
    async readProposal() {
      const secretary = client();
      const context = active;
      if (!context) throw new Error('Откройте секретаря из кабинета и попросите подготовить правки.');
      const checkSnapshot = () => {
        if (active !== context || snapshot() !== context.state) {
          throw new Error('Кабинет изменился. Откройте секретаря снова и запросите актуальные правки.');
        }
      };
      checkSnapshot();
      const raw = await secretary.getProposal();
      checkSnapshot();
      if (raw === null) return null;
      const proposal = prepareSecretaryProposal(raw, context.revision, context.state);
      if (!proposal) return null;
      return {
        reply: proposal.reply,
        descriptions: proposal.descriptions,
        apply(draft: Workspace) {
          checkSnapshot();
          Object.assign(draft, structuredClone(proposal.state));
        },
      };
    },
  };
}
