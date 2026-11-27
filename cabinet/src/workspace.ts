import roadmapData from './roadmaps.json';

export type Horizon = 'now' | 'next' | 'later';
export type KanbanStatus = 'planned' | 'working' | 'review' | 'done';
export type Stage = 'planned' | 'working' | 'review' | 'accepted';
export type Verdict = 'unknown' | 'passed' | 'failed';
export type LaunchStage = 'draft' | 'ready' | 'released';

export interface ProcessDependency {
  from: string;
  to: string;
  kind: 'dependency' | 'blocks';
}

export interface RoadmapBoard {
  id: string;
  title: string;
  description: string;
}

export interface Initiative {
  id: string;
  boardId: string;
  kanbanStatus: KanbanStatus;
  title: string;
  horizon: Horizon;
  audience: string;
  problem: string;
  source: string;
  metric: string;
  baseline: string;
  target: string;
  milestone: string;
  rationale: string;
  revisit: string;
}

export interface Criterion {
  title: string;
  verdict: Verdict;
  evidence: string;
  environment?: string;
}

export interface Task {
  id: string;
  initiativeId: string;
  title: string;
  agent: string;
  stage: Stage;
  context: string;
  session: string;
  environment: string;
  handoff: string;
  blocker?: string;
  reviewMinutes: number;
  criteria: Criterion[];
}

export interface Decision {
  id: string;
  initiativeId: string;
  title: string;
  reason: string;
  optionA: string;
  optionB: string;
  recommendation: string;
  choice: string;
  note: string;
}

export interface Launch {
  id: string;
  initiativeId: string;
  title: string;
  stage: LaunchStage;
  audience: string;
  channel: string;
  promise: string;
  announcement: string;
  readiness?: string;
  measureOn: string;
  outcome: string;
}

export interface Settings {
  period: string;
  reviewDay: string;
  activeLimit: number;
  agentLimit: number;
  weeklyMinutes: number;
  reviewPolicy: string;
}

export interface Workspace {
  boards: RoadmapBoard[];
  initiatives: Initiative[];
  tasks: Task[];
  decisions: Decision[];
  launches: Launch[];
  processDependencies: ProcessDependency[];
  settings: Settings;
  demo: boolean;
}

const demoRoadmaps = roadmapData as Pick<Workspace, 'boards' | 'initiatives'> & {
  processDependencies?: ProcessDependency[];
};

export function createEmptyWorkspace(): Workspace {
  return {
    boards: [{ id: 'main', title: 'Основная', description: '' }],
    initiatives: [],
    tasks: [],
    decisions: [],
    launches: [],
    processDependencies: [],
    settings: {
      period: '23–29 ноября',
      reviewDay: 'Пятница',
      activeLimit: 1,
      agentLimit: 2,
      weeklyMinutes: 180,
      reviewPolicy: 'Для каждого критерия укажи результат и доказательство. Для пользовательского сценария приложи шаги и среду.',
    },
    demo: false,
  };
}

export function createDemoWorkspace(): Workspace {
  const workspace = createEmptyWorkspace();
  workspace.demo = true;
  workspace.boards = demoRoadmaps.boards.map((board) => ({ ...board }));
  workspace.initiatives = demoRoadmaps.initiatives.map((initiative) => ({ ...initiative }));
  workspace.processDependencies = (demoRoadmaps.processDependencies ?? []).map((dependency) => ({ ...dependency }));
  workspace.tasks = [
    {
      id: 'task-output',
      initiativeId: 'initiative-first-result',
      title: 'Переход к выводу после запуска',
      agent: 'Codex',
      stage: 'review',
      context: 'Добавить заметное действие рядом со статусом успешного запуска. По нему открывается вывод этого же запуска.',
      session: 'Codex · #0142',
      environment: 'Linux · тестовый профиль',
      handoff: 'Переход работает на чистом профиле. Осталось повторно открыть вывод после перезапуска.',
      reviewMinutes: 15,
      criteria: [
        {
          title: 'Открывается вывод успешного запуска',
          verdict: 'passed',
          evidence: 'Прогон #0142. В чистом профиле вывод открылся по кнопке после успешного запуска.',
          environment: 'Linux · тестовый профиль',
        },
        {
          title: 'Вывод доступен после перезапуска',
          verdict: 'unknown',
          evidence: '',
        },
      ],
    },
    {
      id: 'task-empty-state',
      initiativeId: 'initiative-first-result',
      title: 'Подсказка, пока вывод готовится',
      agent: 'Claude',
      stage: 'working',
      context: 'Во время запуска пояснить, где появится вывод. После завершения заменить подсказку действием.',
      session: 'Claude · #0096',
      environment: '',
      handoff: '',
      reviewMinutes: 0,
      criteria: [
        { title: 'Во время запуска видно, где появится вывод', verdict: 'unknown', evidence: '' },
      ],
    },
    {
      id: 'task-pilot-scenario',
      initiativeId: 'initiative-first-result',
      title: 'Сценарий для пяти участников пилота',
      agent: 'Codex',
      stage: 'working',
      blocker: 'Ждём решения об аудитории пилота.',
      context: 'Подготовить одинаковое задание для пяти новых пользователей и таблицу для времени и результата каждой попытки.',
      session: 'Codex · #0149',
      environment: '',
      handoff: '',
      reviewMinutes: 0,
      criteria: [
        { title: 'В задании нет подсказки о расположении вывода', verdict: 'unknown', evidence: '' },
        { title: 'Таблица фиксирует попытку, время и результат', verdict: 'unknown', evidence: '' },
      ],
    },
    {
      id: 'task-feedback-notes',
      initiativeId: 'initiative-first-result',
      title: 'Собрать пользовательские сигналы',
      agent: 'Claude',
      stage: 'accepted',
      context: 'Свести интервью R12 и R19 и выделить общую точку затруднения.',
      session: 'Claude · #0089',
      environment: 'Заметки в папке интервью',
      handoff: 'Оба участника завершили запуск и искали вывод в истории чата.',
      reviewMinutes: 20,
      criteria: [
        {
          title: 'Общий сигнал связан с обоими интервью',
          verdict: 'passed',
          evidence: 'В сводке приведены наблюдения из R12 и R19 с указанием шага после запуска.',
          environment: 'Заметки в папке интервью',
        },
      ],
    },
    {
      id: 'task-pilot-metrics',
      initiativeId: 'initiative-pilot-criteria',
      title: 'Подготовить журнал попыток',
      agent: 'Codex',
      stage: 'planned',
      context: 'Собрать форму для измерения времени до открытия вывода, результата попытки и подсказок участнику.',
      session: 'Codex · #0151',
      environment: '',
      handoff: 'Черновик формы содержит время старта и время открытия вывода. Осталось проверить запись попыток с подсказкой.',
      reviewMinutes: 0,
      criteria: [
        { title: 'Форма отличает самостоятельный результат от подсказки', verdict: 'unknown', evidence: '' },
      ],
    },
    {
      id: 'task-pilot-dry-run',
      initiativeId: 'initiative-pilot-criteria',
      title: 'Проверить сценарий до приглашений',
      agent: 'Claude',
      stage: 'review',
      context: 'Пройти сценарий в чистом профиле. Отдельно проверить, что инструкция не подсказывает расположение вывода.',
      session: 'Claude · #0101',
      environment: 'Linux · чистый профиль',
      handoff: 'Первый контрольный прогон записан. Требуется сверить отметки времени с журналом попыток.',
      reviewMinutes: 8,
      criteria: [
        {
          title: 'Инструкция оставляет поиск вывода участнику',
          verdict: 'passed',
          evidence: 'Контрольный прогон #0101 начался с инструкции «Запустите агента и найдите его вывод». Расположение элемента не называлось.',
          environment: 'Linux · чистый профиль',
        },
        { title: 'Время в журнале совпадает с контрольным прогоном', verdict: 'unknown', evidence: '' },
      ],
    },
  ];
  workspace.decisions = [
    {
      id: 'decision-output-position',
      initiativeId: 'initiative-first-result',
      title: 'Где показать переход к выводу',
      reason: 'Выбор нужен до замера на пилоте, чтобы все участники увидели один сценарий.',
      optionA: 'Рядом со статусом завершения в чате',
      optionB: 'В деталях запуска',
      recommendation: 'Показать рядом со статусом. В обоих интервью люди продолжали искать вывод в чате.',
      choice: '',
      note: '',
    },
    {
      id: 'decision-pilot-audience',
      initiativeId: 'initiative-first-result',
      title: 'Кого позвать в пилот',
      reason: 'Нужно набрать участников до пятничного разбора.',
      optionA: 'Пять новых пользователей',
      optionB: 'Участники прошлых интервью',
      recommendation: 'Позвать новых пользователей, чтобы проверить, находят ли они вывод при первом знакомстве.',
      choice: '',
      note: '',
    },
    {
      id: 'decision-pilot-format',
      initiativeId: 'initiative-pilot-criteria',
      title: 'Как наблюдать за пилотом',
      reason: 'От формата зависит текст приглашения и то, какие данные сможем собрать без подсказок.',
      optionA: 'Короткая сессия с наблюдателем',
      optionB: 'Самостоятельный прогон с анкетой',
      recommendation: 'Для первого замера выбрать наблюдение. Так будет видно, где участники ищут вывод до обращения за помощью.',
      choice: '',
      note: '',
    },
  ];
  workspace.launches = [
    {
      id: 'launch-first-result-pilot',
      initiativeId: 'initiative-first-result',
      title: 'Пилот перехода к выводу',
      stage: 'draft',
      audience: 'Пять новых пользователей HoH',
      channel: 'Личное приглашение',
      promise: 'После успешного запуска вывод открывается прямо из чата.',
      readiness: 'Приёмка пройдена, аудитория пилота согласована.',
      announcement: 'Попробуй запустить агента и найди его вывод. Мы хотим понять, где ты ожидаешь увидеть результат и сколько времени занимает переход.',
      measureOn: '2026-11-27',
      outcome: '',
    },
    {
      id: 'launch-status-copy',
      initiativeId: 'initiative-first-result',
      title: 'Статус успешного запуска',
      stage: 'released',
      audience: 'Участники первого тестирования',
      channel: 'Личное сообщение',
      promise: 'В чате видно, когда агент завершил запуск.',
      announcement: 'В истории чата появилось явное сообщение об успешном завершении запуска.',
      measureOn: '2026-11-20',
      outcome: '4 из 5 участников заметили завершение. Только 2 из 5 нашли вывод без подсказки.',
    },
    {
      id: 'launch-strategy-pilot',
      initiativeId: 'initiative-pilot-criteria',
      title: 'Следующий пилот первого запуска',
      stage: 'draft',
      audience: 'Пять участников, которые ещё не пользовались HoH',
      channel: 'Личные приглашения',
      promise: 'Новый пользователь проверяет первый запуск на своём примере.',
      readiness: 'Сценарий принят, формат наблюдения выбран.',
      announcement: 'Приглашаем проверить, насколько понятно, где искать результат первого запуска агента. Прогон займёт около 15 минут.',
      measureOn: '2026-12-02',
      outcome: '',
    },
  ];
  return workspace;
}
