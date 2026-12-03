import { prepareSecretaryProposal, secretaryInstructions } from './secretary-edits.js';
import { type Card, type Workspace, type WorkspaceStorage, type WorkspaceStore } from './workspace.js';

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

type Selection = { page: string; boardId: string | null; cardId?: string; reportId?: string };

const encoder = new TextEncoder();
const CONTEXT_BYTES = 120 * 1024;

function chatContext(state: Workspace, selected: Selection) {
  const reports = state.reports.map(({ id, title, createdAt }) => ({ id, title, createdAt }));
  const cardSummaries = state.cards.map(({ details, ...card }) => card.id === selected.cardId ? { ...card, details } : card);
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
    ...reports.filter(report => report.id === (selected.reportId ?? state.homeReportId)),
    ...reports.filter(report => report.id !== (selected.reportId ?? state.homeReportId)),
  ], 16 * 1024);
  const selectedCard = state.cards.find(card => card.id === selected.cardId);
  let focused: Card | undefined = selectedCard;
  if (focused && encoder.encode(JSON.stringify(focused)).length + 1 > remaining) {
    const { details, description, ...card } = focused;
    focused = { ...card, description: description.slice(0, 1800), details: {
      assignee: details?.assignee, participants: details?.participants?.slice(0, 5), tags: details?.tags?.slice(0, 5),
      checklist: details?.checklist?.slice(0, 8), comments: details?.comments?.slice(-3), activity: details?.activity?.slice(-3),
    } };
  }
  const cards = take([
    ...(focused ? [focused] : []),
    ...cardSummaries.filter(card => card.id !== selected.cardId && card.boardId === selected.boardId),
    ...cardSummaries.filter(card => card.id !== selected.cardId && card.boardId !== selected.boardId),
  ].map(card => card.id === selected.cardId ? card : { ...card, description: card.description.slice(0, 1800) }), remaining);
  return { ...selected, workspace: { ...workspace, boards, cards, reports: reportList }, truncated: true };
}

export function connectSecretaryChat(sdk: WorkspaceSdk | undefined, store: WorkspaceStore, selection: () => Selection) {
  let active: { state: Workspace; revision: string } | undefined;

  function client() {
    const secretary = sdk?.secretary;
    if (typeof secretary?.openChat !== 'function' || typeof secretary.getProposal !== 'function') {
      throw new Error('Для чата секретаря нужен Workspace UI SDK.');
    }
    return secretary;
  }

  return {
    async open() {
      const secretary = client();
      const state = store.state;
      const revision = store.revision ?? 'empty';
      await secretary.openChat({
        revision,
        instructions: secretaryInstructions,
        context: chatContext(state, selection()),
      });
      active = { state, revision };
    },
    async readProposal() {
      const secretary = client();
      const context = active ?? { state: store.state, revision: store.revision ?? 'empty' };
      const checkSnapshot = () => {
        if (store.state !== context.state) {
          throw new Error('Кабинет изменился. Откройте секретаря снова и запросите актуальные правки.');
        }
      };
      checkSnapshot();
      const raw = await secretary.getProposal();
      checkSnapshot();
      if (raw === null) {
        if (!active) throw new Error('Откройте секретаря из кабинета и попросите подготовить правки.');
        return null;
      }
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
