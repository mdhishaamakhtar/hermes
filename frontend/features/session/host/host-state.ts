/**
 * The organiser's view of a live session, as a reducer. Every REST snapshot
 * and STOMP message the host receives becomes an action here; the hook owns
 * the wiring, this file owns what the host is looking at.
 */
import type {
  DisplayMode,
  PassageTimerMode,
  QuestionType,
  SessionStatus,
} from "@/lib/types";
import { byOrderIndex } from "@/lib/options";
import {
  emptyStats,
  IDLE_COUNTDOWN,
  numberKeyed,
  patchStats,
  scoringOptionIds,
  startCountdown,
  statsFromSnapshot,
  stopCountdown,
  type Countdown,
} from "../session-state";
import type {
  AnswerRevealMsg,
  AnswerUpdateMsg,
  HostSessionSync,
  HostSyncQuestion,
  LeaderboardEntry,
  LobbySnapshot,
  OptionInfo,
  PassageDisplayedMsg,
  PlayerInfo,
  QuestionDisplayedMsg,
  QuestionLifecycle,
  QuestionStats,
  ScoringRules,
  SessionResults,
  StageScene,
} from "../session-types";

/** A question on stage, numbered by its position in the quiz. */
export interface StageQuestion {
  id: number;
  number: number;
  text: string;
  questionType: QuestionType;
  options: OptionInfo[];
  /** No right answer: the reveal shows the split, not a key. */
  poll: boolean;
}

export interface StagePassage {
  id: number;
  text: string;
  timerMode: PassageTimerMode;
}

export interface HostState {
  hydrated: boolean;
  status: SessionStatus;
  title: string;
  lifecycle: QuestionLifecycle;
  joinCode: string;
  participantCount: number;
  /** One question, or every question of an all-together passage. */
  questions: StageQuestion[];
  passage: StagePassage | null;
  totalQuestions: number;
  displayMode: DisplayMode;
  countdown: Countdown;
  stats: Record<number, QuestionStats>;
  leaderboard: LeaderboardEntry[];
  results: SessionResults | null;
  scoring: ScoringRules;
  /** Everyone in the room, in the order they arrived. */
  players: PlayerInfo[];
  scene: StageScene;
}

export type HostAction =
  | { type: "SYNC"; sync: HostSessionSync; at: number }
  | { type: "LOBBY"; lobby: LobbySnapshot }
  | { type: "STATUS"; status: SessionStatus }
  | { type: "RESULTS"; results: SessionResults }
  | { type: "QUESTION_DISPLAYED"; message: QuestionDisplayedMsg }
  | { type: "PASSAGE_DISPLAYED"; message: PassageDisplayedMsg }
  | { type: "TIMER_START"; seconds: number; at: number }
  | { type: "FROZEN" }
  | {
      type: "REVIEWED";
      questionId: number;
      correctOptionIds: number[];
      optionPoints: Record<number, number>;
      /** A correction after grading: scores change, the phase does not. */
      correction: boolean;
    }
  | { type: "ANSWERS"; message: AnswerUpdateMsg | AnswerRevealMsg }
  | { type: "LEADERBOARD"; leaderboard: LeaderboardEntry[] }
  | { type: "PARTICIPANTS"; count: number }
  | { type: "JOINED"; count: number; player: PlayerInfo }
  | { type: "LEFT"; count: number; participantId: number }
  | { type: "SCENE"; scene: StageScene }
  | { type: "ENDED"; leaderboard?: LeaderboardEntry[] };

export function initialHostState(joinCode: string): HostState {
  return {
    hydrated: false,
    status: "LOBBY",
    title: "",
    lifecycle: "DISPLAYED",
    joinCode,
    participantCount: 0,
    questions: [],
    passage: null,
    totalQuestions: 0,
    displayMode: "LIVE",
    countdown: IDLE_COUNTDOWN,
    stats: {},
    leaderboard: [],
    results: null,
    scoring: { penalties: false, speedScoring: false },
    players: [],
    scene: "QUESTION",
  };
}

function toStage(question: HostSyncQuestion): StageQuestion {
  return {
    id: question.id,
    number: question.orderIndex,
    text: question.text,
    questionType: question.questionType,
    options: byOrderIndex(question.options),
    poll: question.poll ?? false,
  };
}

/** Whether these are the questions already on stage, so not news. */
function onStage(state: HostState, questionIds: number[]) {
  return (
    state.questions.length === questionIds.length &&
    state.questions.every((question, i) => question.id === questionIds[i])
  );
}

/** Fresh stats for questions arriving on stage, keeping any already known. */
function withEmptyStats(
  stats: Record<number, QuestionStats>,
  questions: StageQuestion[],
  reset: boolean,
) {
  const next = { ...stats };
  for (const question of questions) {
    if (reset || !next[question.id]) next[question.id] = emptyStats();
  }
  return next;
}

export function hostReducer(state: HostState, action: HostAction): HostState {
  switch (action.type) {
    case "SYNC": {
      const { sync } = action;
      const block = sync.currentPassage;
      const single = sync.currentQuestion;
      const lifecycle = sync.questionLifecycle ?? state.lifecycle;
      const limit =
        (block ? block.timeLimitSeconds : single?.timeLimitSeconds) ?? 0;
      return {
        ...state,
        hydrated: true,
        status: sync.status,
        lifecycle,
        joinCode: sync.joinCode || state.joinCode,
        participantCount: sync.participantCount,
        questions: block
          ? block.subQuestions.map(toStage)
          : single
            ? [toStage(single)]
            : [],
        passage: block
          ? { id: block.id, text: block.text, timerMode: block.timerMode }
          : single?.passage
            ? { ...single.passage, timerMode: "PER_SUB_QUESTION" }
            : null,
        totalQuestions:
          block?.totalQuestions ??
          single?.totalQuestions ??
          state.totalQuestions,
        displayMode:
          block?.effectiveDisplayMode ??
          single?.effectiveDisplayMode ??
          state.displayMode,
        countdown:
          lifecycle === "TIMED"
            ? startCountdown(
                state.countdown,
                sync.timeLeftSeconds ?? 0,
                limit || (sync.timeLeftSeconds ?? 0),
                action.at,
              )
            : stopCountdown(state.countdown),
        stats: statsFromSnapshot(sync.questionStatsById),
        leaderboard: sync.leaderboard.length
          ? sync.leaderboard
          : state.leaderboard,
        scoring: sync.scoring ?? state.scoring,
        scene: sync.scene ?? "QUESTION",
      };
    }

    case "LOBBY":
      return {
        ...state,
        hydrated: true,
        status: action.lobby.status,
        participantCount: action.lobby.participantCount,
        joinCode: action.lobby.joinCode || state.joinCode,
        title: action.lobby.quizTitle ?? state.title,
        players: action.lobby.players ?? state.players,
      };

    case "STATUS":
      return { ...state, hydrated: true, status: action.status };

    case "RESULTS":
      return {
        ...state,
        results: action.results,
        leaderboard: action.results.leaderboard,
      };

    case "QUESTION_DISPLAYED": {
      const message = action.message;
      if (onStage(state, [message.questionId])) return state;
      const question: StageQuestion = {
        id: message.questionId,
        number: message.questionIndex,
        text: message.text,
        questionType: message.questionType,
        options: byOrderIndex(message.options),
        poll: message.poll ?? false,
      };
      return {
        ...state,
        status: "ACTIVE",
        lifecycle: "DISPLAYED",
        questions: [question],
        passage: message.passage
          ? { ...message.passage, timerMode: "PER_SUB_QUESTION" }
          : null,
        totalQuestions: message.totalQuestions,
        displayMode: message.effectiveDisplayMode,
        countdown: stopCountdown(state.countdown),
        stats: withEmptyStats(state.stats, [question], true),
        scene: "QUESTION",
      };
    }

    case "PASSAGE_DISPLAYED": {
      const message = action.message;
      const questions = message.subQuestions.map((question, index) => ({
        id: question.questionId,
        number: message.questionIndex + index,
        text: question.text,
        questionType: question.questionType,
        options: byOrderIndex(question.options),
        poll: question.poll ?? false,
      }));
      if (
        onStage(
          state,
          questions.map((question) => question.id),
        )
      ) {
        return state;
      }
      return {
        ...state,
        status: "ACTIVE",
        lifecycle: "DISPLAYED",
        questions,
        passage: {
          id: message.passageId,
          text: message.passageText,
          timerMode: "ENTIRE_PASSAGE",
        },
        totalQuestions: message.totalQuestions,
        displayMode: message.effectiveDisplayMode,
        countdown: stopCountdown(state.countdown),
        stats: withEmptyStats(state.stats, questions, false),
        scene: "QUESTION",
      };
    }

    case "TIMER_START":
      return {
        ...state,
        status: "ACTIVE",
        lifecycle: "TIMED",
        countdown: startCountdown(
          state.countdown,
          action.seconds,
          action.seconds,
          action.at,
        ),
      };

    case "FROZEN":
      return {
        ...state,
        lifecycle: "FROZEN",
        countdown: stopCountdown(state.countdown),
      };

    case "REVIEWED":
      return {
        ...state,
        lifecycle: action.correction ? state.lifecycle : "REVIEWING",
        stats: patchStats(state.stats, action.questionId, {
          correctOptionIds: scoringOptionIds(
            action.optionPoints,
            action.correctOptionIds,
          ),
          optionPoints: action.optionPoints,
          reviewed: true,
        }),
      };

    case "ANSWERS": {
      const message = action.message;
      return {
        ...state,
        stats: patchStats(state.stats, message.questionId, {
          counts: numberKeyed(message.counts),
          totalAnswered: message.totalAnswered,
          totalParticipants: message.totalParticipants,
          ...(message.event === "ANSWER_UPDATE"
            ? { totalLockedIn: message.totalLockedIn }
            : { revealed: true }),
        }),
      };
    }

    case "LEADERBOARD":
      return { ...state, leaderboard: action.leaderboard };

    case "PARTICIPANTS":
      return { ...state, participantCount: action.count };

    case "JOINED":
      return {
        ...state,
        participantCount: action.count,
        players: state.players.some(
          (player) => player.participantId === action.player.participantId,
        )
          ? state.players
          : [...state.players, action.player],
      };

    case "LEFT":
      return {
        ...state,
        participantCount: action.count,
        players: state.players.filter(
          (player) => player.participantId !== action.participantId,
        ),
        leaderboard: state.leaderboard.filter(
          (entry) => entry.participantId !== action.participantId,
        ),
      };

    case "SCENE":
      return { ...state, scene: action.scene };

    case "ENDED":
      return {
        ...state,
        status: "ENDED",
        leaderboard: action.leaderboard ?? state.leaderboard,
      };
  }
}
