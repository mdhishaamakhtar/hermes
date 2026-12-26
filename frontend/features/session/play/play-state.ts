/**
 * A player's view of a live session, as a reducer: the authority on what a
 * player currently sees. REST rejoin snapshots and STOMP messages arrive as
 * actions; answer syncing lives in the hook.
 */
import type { DisplayMode, QuestionType, SessionStatus } from "@/lib/types";
import { byOrderIndex } from "@/lib/options";
import {
  emptyStats,
  IDLE_COUNTDOWN,
  numberKeyed,
  scoringOptionIds,
  startCountdown,
  statsFromSnapshot,
  stopCountdown,
  type Countdown,
} from "../session-state";
import type {
  AnswerRevealMsg,
  AnswerUpdateMsg,
  LeaderboardEntry,
  OptionInfo,
  PassageDisplayedMsg,
  QuestionDisplayedMsg,
  QuestionLifecycle,
  QuestionStats,
  RejoinQuestion,
  RejoinResponse,
  ScoringRules,
  StageScene,
} from "../session-types";
import type { StagePassage } from "../host/host-state";

export interface PlayQuestion {
  id: number;
  /** Position in the quiz, as the host's screen shows it. */
  number: number;
  text: string;
  questionType: QuestionType;
  /** No right answer: the player votes and nobody scores. */
  poll: boolean;
  options: OptionInfo[];
  selected: number[];
  lockedIn: boolean;
  stats: QuestionStats;
  /** What the server graded this player's answer, once it is reviewed. */
  earned: number | null;
}

export type SyncStatus = "idle" | "saving" | "retrying" | "error";

export interface PlayState {
  hydrated: boolean;
  /** The server does not know this player in this session any more. */
  missing: boolean;
  /** The host took this player out of the session. */
  removed: boolean;
  status: SessionStatus;
  lifecycle: QuestionLifecycle;
  title: string;
  participantId: number | null;
  participantCount: number;
  questions: PlayQuestion[];
  /**
   * What the player has picked and locked, by question. Kept apart from the
   * questions on screen, so putting one up again (a replayed event, a late
   * snapshot) can't lose a pick made in the meantime.
   */
  picks: Record<number, Pick<PlayQuestion, "selected" | "lockedIn">>;
  passage: StagePassage | null;
  totalQuestions: number;
  displayMode: DisplayMode;
  countdown: Countdown;
  leaderboard: LeaderboardEntry[];
  scoring: ScoringRules;
  /** What the big screen is showing. */
  scene: StageScene;
  sync: { status: SyncStatus; message: string };
}

export type PlayAction =
  | {
      type: "REJOINED";
      response: RejoinResponse;
      /** When the snapshot arrived, in epoch milliseconds. */
      at: number;
      /**
       * Questions whose pick or lock the server may not have yet; they keep
       * what the player has on screen.
       */
      keep?: number[];
    }
  | { type: "MISSING" }
  | { type: "QUESTION_DISPLAYED"; message: QuestionDisplayedMsg }
  | { type: "PASSAGE_DISPLAYED"; message: PassageDisplayedMsg }
  | { type: "TIMER_START"; seconds: number; at: number }
  | { type: "FROZEN"; questionId: number | null }
  | {
      type: "REVIEWED";
      questionId: number;
      correctOptionIds: number[];
      optionPoints: Record<number, number>;
      /** Every answering player's score on this question, by participant. */
      scores: Record<number, number>;
      correction: boolean;
    }
  | { type: "ANSWERS"; message: AnswerUpdateMsg | AnswerRevealMsg }
  | {
      type: "LEADERBOARD";
      leaderboard: LeaderboardEntry[];
      totalParticipants: number;
    }
  | { type: "PARTICIPANTS"; count: number }
  | { type: "LEFT"; count: number; participantId: number }
  | { type: "SCENE"; scene: StageScene }
  | { type: "ENDED" }
  | { type: "SYNC"; status: SyncStatus; message?: string }
  | { type: "SELECT"; questionId: number; selected: number[] }
  | { type: "LOCKED"; questionId: number; lockedIn: boolean };

export const initialPlayState: PlayState = {
  hydrated: false,
  missing: false,
  removed: false,
  status: "LOBBY",
  lifecycle: "DISPLAYED",
  title: "",
  participantId: null,
  participantCount: 0,
  questions: [],
  picks: {},
  passage: null,
  totalQuestions: 0,
  displayMode: "LIVE",
  countdown: IDLE_COUNTDOWN,
  leaderboard: [],
  scoring: { penalties: false, speedScoring: false },
  scene: "QUESTION",
  sync: { status: "idle", message: "" },
};

function fresh(
  id: number,
  number: number,
  text: string,
  questionType: QuestionType,
  options: OptionInfo[],
  poll = false,
  pick: PlayState["picks"][number] = { selected: [], lockedIn: false },
): PlayQuestion {
  return {
    id,
    number,
    text,
    questionType,
    poll,
    options: byOrderIndex(options),
    selected: pick.selected,
    lockedIn: pick.lockedIn,
    stats: emptyStats(),
    earned: null,
  };
}

function fromRejoin(
  question: RejoinQuestion,
  number: number,
  stats: Record<number, QuestionStats>,
  myScores: Record<number, number>,
): PlayQuestion {
  return {
    ...fresh(
      question.id,
      number,
      question.text,
      question.questionType,
      question.options,
      question.poll,
    ),
    selected: question.selectedOptionIds.map(Number),
    lockedIn: question.lockedIn,
    stats: stats[question.id] ?? emptyStats(),
    earned: stats[question.id]?.reviewed ? (myScores[question.id] ?? 0) : null,
  };
}

/** The snapshot's questions, with the player's unconfirmed picks kept. */
function withKept(
  snapshot: PlayQuestion[],
  picks: PlayState["picks"],
  keep: number[] = [],
): PlayQuestion[] {
  return snapshot.map((question) => {
    const mine = keep.includes(question.id) ? picks[question.id] : undefined;
    return mine
      ? {
          ...question,
          selected: mine.selected,
          lockedIn: question.lockedIn || mine.lockedIn,
        }
      : question;
  });
}

function rememberPicks(
  picks: PlayState["picks"],
  questions: PlayQuestion[],
): PlayState["picks"] {
  return {
    ...picks,
    ...Object.fromEntries(
      questions.map(({ id, selected, lockedIn }) => [
        id,
        { selected, lockedIn },
      ]),
    ),
  };
}

/** Whether these are the questions already on screen, so not news. */
function onScreen(state: PlayState, questionIds: number[]) {
  return (
    state.questions.length === questionIds.length &&
    state.questions.every((question, i) => question.id === questionIds[i])
  );
}

function updateQuestion(
  questions: PlayQuestion[],
  questionId: number,
  change: (question: PlayQuestion) => PlayQuestion,
) {
  return questions.map((question) =>
    question.id === questionId ? change(question) : question,
  );
}

export function playReducer(state: PlayState, action: PlayAction): PlayState {
  switch (action.type) {
    case "REJOINED": {
      const { response } = action;
      const block = response.currentPassage;
      const single = response.currentQuestion;
      const stats = statsFromSnapshot(response.questionStatsById);
      const myScores = numberKeyed(response.myScores);
      const lifecycle = response.questionLifecycle ?? "DISPLAYED";
      const left = response.timeLeftSeconds;
      const limit =
        (block ? block.timeLimitSeconds : single?.timeLimitSeconds) ?? 0;
      const questions = withKept(
        block
          ? block.subQuestions.map((question, index) =>
              fromRejoin(
                question,
                block.questionIndex + index,
                stats,
                myScores,
              ),
            )
          : single
            ? [fromRejoin(single, single.orderIndex, stats, myScores)]
            : [],
        state.picks,
        action.keep,
      );
      return {
        ...state,
        hydrated: true,
        missing: false,
        status: response.status,
        lifecycle,
        title: response.sessionTitle,
        participantId: response.participantId,
        participantCount: response.participantCount,
        questions,
        picks: rememberPicks(state.picks, questions),
        passage: block
          ? { id: block.id, text: block.text, timerMode: block.timerMode }
          : (single?.passage ?? null),
        totalQuestions:
          block?.totalQuestions ??
          single?.totalQuestions ??
          state.totalQuestions,
        displayMode:
          block?.effectiveDisplayMode ??
          single?.effectiveDisplayMode ??
          state.displayMode,
        countdown:
          lifecycle === "TIMED" && left != null
            ? startCountdown(state.countdown, left, limit || left, action.at)
            : stopCountdown(state.countdown),
        leaderboard: response.leaderboard,
        scoring: response.scoring ?? state.scoring,
        scene: response.scene ?? "QUESTION",
      };
    }

    case "MISSING":
      return { ...state, hydrated: true, missing: true };

    case "QUESTION_DISPLAYED": {
      const message = action.message;
      if (onScreen(state, [message.questionId])) return state;
      return {
        ...state,
        status: "ACTIVE",
        lifecycle: "DISPLAYED",
        questions: [
          fresh(
            message.questionId,
            message.questionIndex,
            message.text,
            message.questionType,
            message.options,
            message.poll,
            state.picks[message.questionId],
          ),
        ],
        passage: message.passage
          ? { ...message.passage, timerMode: "PER_SUB_QUESTION" }
          : null,
        totalQuestions: message.totalQuestions,
        displayMode: message.effectiveDisplayMode,
        countdown: stopCountdown(state.countdown),
        scene: "QUESTION",
        sync: { status: "idle", message: "" },
      };
    }

    case "PASSAGE_DISPLAYED": {
      const message = action.message;
      if (
        onScreen(
          state,
          message.subQuestions.map((question) => question.questionId),
        )
      ) {
        return state;
      }
      return {
        ...state,
        status: "ACTIVE",
        lifecycle: "DISPLAYED",
        questions: message.subQuestions.map((question, index) =>
          fresh(
            question.questionId,
            message.questionIndex + index,
            question.text,
            question.questionType,
            question.options,
            question.poll,
            state.picks[question.questionId],
          ),
        ),
        passage: {
          id: message.passageId,
          text: message.passageText,
          timerMode: "ENTIRE_PASSAGE",
        },
        totalQuestions: message.totalQuestions,
        displayMode: message.effectiveDisplayMode,
        countdown: stopCountdown(state.countdown),
        scene: "QUESTION",
        sync: { status: "idle", message: "" },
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
        // A frozen question takes no more answers: lock it in as it stands.
        questions: state.questions.map((question) =>
          action.questionId === null || question.id === action.questionId
            ? { ...question, lockedIn: true }
            : question,
        ),
      };

    case "REVIEWED":
      return {
        ...state,
        lifecycle: action.correction ? state.lifecycle : "REVIEWING",
        questions: updateQuestion(state.questions, action.questionId, (q) => ({
          ...q,
          lockedIn: true,
          earned:
            state.participantId !== null
              ? (action.scores[state.participantId] ?? 0)
              : q.earned,
          stats: {
            ...q.stats,
            correctOptionIds: scoringOptionIds(
              action.optionPoints,
              action.correctOptionIds,
            ),
            optionPoints: action.optionPoints,
            reviewed: true,
          },
        })),
      };

    case "ANSWERS": {
      const message = action.message;
      return {
        ...state,
        questions: updateQuestion(state.questions, message.questionId, (q) => ({
          ...q,
          stats: {
            ...q.stats,
            counts: numberKeyed(message.counts),
            totalAnswered: message.totalAnswered,
            totalParticipants: message.totalParticipants,
            ...(message.event === "ANSWER_UPDATE"
              ? { totalLockedIn: message.totalLockedIn }
              : { revealed: true }),
          },
        })),
      };
    }

    case "LEADERBOARD":
      return {
        ...state,
        leaderboard: action.leaderboard,
        participantCount: action.totalParticipants,
      };

    case "PARTICIPANTS":
      return { ...state, participantCount: action.count };

    case "LEFT":
      return action.participantId === state.participantId
        ? { ...state, removed: true }
        : { ...state, participantCount: action.count };

    case "SCENE":
      return { ...state, scene: action.scene };

    case "ENDED":
      return { ...state, status: "ENDED" };

    case "SYNC":
      return {
        ...state,
        sync: { status: action.status, message: action.message ?? "" },
      };

    case "SELECT":
      return withPick(state, action.questionId, { selected: action.selected });

    case "LOCKED":
      return withPick(state, action.questionId, { lockedIn: action.lockedIn });
  }
}

/** The player changed a pick or a lock on a question on screen. */
function withPick(
  state: PlayState,
  questionId: number,
  change: Partial<PlayState["picks"][number]>,
): PlayState {
  const questions = updateQuestion(state.questions, questionId, (question) => ({
    ...question,
    ...change,
  }));
  return {
    ...state,
    questions,
    picks: rememberPicks(
      state.picks,
      questions.filter((question) => question.id === questionId),
    ),
  };
}
