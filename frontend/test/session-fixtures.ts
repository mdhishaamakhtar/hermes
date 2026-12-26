import type {
  HostSessionSync,
  OptionInfo,
  QuestionDisplayedMsg,
  QuestionStats,
  RejoinResponse,
} from "@/features/session/session-types";

/** Two options, given out of order as the server may send them. */
export const OPTIONS: OptionInfo[] = [
  { id: 2, text: "Venus", orderIndex: 1 },
  { id: 1, text: "Jupiter", orderIndex: 0 },
];

export function stats(patch: Partial<QuestionStats> = {}): QuestionStats {
  return {
    counts: {},
    totalAnswered: 0,
    totalLockedIn: 0,
    totalParticipants: 0,
    correctOptionIds: [],
    optionPoints: {},
    revealed: false,
    reviewed: false,
    ...patch,
  };
}

export function displayed(
  questionId: number,
  patch: Partial<QuestionDisplayedMsg> = {},
): QuestionDisplayedMsg {
  return {
    event: "QUESTION_DISPLAYED",
    questionId,
    text: `Question ${questionId}`,
    questionType: "SINGLE_SELECT",
    options: OPTIONS,
    questionIndex: 1,
    totalQuestions: 3,
    passage: null,
    effectiveDisplayMode: "LIVE",
    poll: false,
    ...patch,
  };
}

/** A player's snapshot, on question `questionId` with its timer running. */
export function rejoined(
  questionId: number,
  patch: Partial<RejoinResponse> = {},
  question: Partial<NonNullable<RejoinResponse["currentQuestion"]>> = {},
): RejoinResponse {
  return {
    participantId: 11,
    sessionId: 9,
    status: "ACTIVE",
    questionLifecycle: "TIMED",
    sessionTitle: "Space",
    participantCount: 4,
    currentQuestion: {
      id: questionId,
      text: `Question ${questionId}`,
      orderIndex: 1,
      timeLimitSeconds: 20,
      questionType: "SINGLE_SELECT",
      options: OPTIONS,
      selectedOptionIds: [],
      lockedIn: false,
      poll: false,
      totalQuestions: 3,
      effectiveDisplayMode: "LIVE",
      passage: null,
      ...question,
    },
    currentPassage: null,
    questionStatsById: {},
    leaderboard: [],
    timeLeftSeconds: 12,
    myScores: {},
    scoring: { penalties: false, speedScoring: false },
    scene: "QUESTION",
    ...patch,
  };
}

export function hostSync(
  questionId: number,
  patch: Partial<HostSessionSync> = {},
): HostSessionSync {
  return {
    sessionId: 9,
    status: "ACTIVE",
    questionLifecycle: "TIMED",
    joinCode: "K7Q2XM",
    participantCount: 4,
    currentQuestion: {
      id: questionId,
      text: `Question ${questionId}`,
      orderIndex: 1,
      timeLimitSeconds: 20,
      questionType: "SINGLE_SELECT",
      options: OPTIONS,
      poll: false,
      totalQuestions: 3,
      effectiveDisplayMode: "LIVE",
      passage: null,
    },
    currentPassage: null,
    questionStatsById: {},
    leaderboard: [],
    timeLeftSeconds: 12,
    scoring: { penalties: false, speedScoring: false },
    scene: "QUESTION",
    ...patch,
  };
}
