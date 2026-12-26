/**
 * REST snapshots and STOMP messages exactly as the backend sends them
 * (dto/session/*, dto/ws/WsPayloads.java). Edit in step with the server, never
 * to suit a view.
 */
import type {
  DisplayMode,
  PassageTimerMode,
  QuestionType,
  SessionStatus,
} from "@/lib/types";

export type QuestionLifecycle = "DISPLAYED" | "TIMED" | "FROZEN" | "REVIEWING";

export type StageScene = "QUESTION" | "STANDINGS";

export interface PlayerInfo {
  participantId: number;
  displayName: string;
}

export interface OptionInfo {
  id: number;
  text: string;
  orderIndex: number;
}

export interface QuestionStats {
  counts: Record<number, number>;
  totalAnswered: number;
  totalLockedIn: number;
  totalParticipants: number;
  correctOptionIds: number[];
  optionPoints: Record<number, number>;
  revealed: boolean;
  reviewed: boolean;
}

export interface ScoringRules {
  penalties: boolean;
  speedScoring: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  participantId: number;
  displayName: string;
  score: number;
}

export interface HostSyncQuestion {
  id: number;
  text: string;
  questionType: QuestionType;
  orderIndex: number;
  totalQuestions: number;
  timeLimitSeconds: number;
  effectiveDisplayMode: DisplayMode;
  passage: { id: number; text: string } | null;
  options: OptionInfo[];
  poll: boolean;
}

export interface HostSessionSync {
  sessionId: number;
  status: SessionStatus;
  questionLifecycle: QuestionLifecycle | null;
  joinCode: string;
  participantCount: number;
  currentQuestion: HostSyncQuestion | null;
  currentPassage: {
    id: number;
    text: string;
    timerMode: PassageTimerMode;
    questionIndex: number;
    totalQuestions: number;
    timeLimitSeconds: number | null;
    effectiveDisplayMode: DisplayMode;
    subQuestions: HostSyncQuestion[];
  } | null;
  questionStatsById: Record<string, QuestionStats>;
  leaderboard: LeaderboardEntry[];
  timeLeftSeconds: number | null;
  scoring: ScoringRules;
  scene: StageScene;
}

export interface LobbySnapshot {
  status: SessionStatus;
  participantCount: number;
  joinCode: string;
  quizTitle: string;
  players: PlayerInfo[];
}

export interface RejoinQuestion {
  id: number;
  text: string;
  orderIndex: number;
  timeLimitSeconds: number;
  questionType: QuestionType;
  options: OptionInfo[];
  selectedOptionIds: number[];
  lockedIn: boolean;
  poll: boolean;
}

export interface RejoinResponse {
  participantId: number;
  sessionId: number;
  status: SessionStatus;
  questionLifecycle: QuestionLifecycle | null;
  sessionTitle: string;
  participantCount: number;
  currentQuestion:
    | (RejoinQuestion & {
        totalQuestions: number;
        effectiveDisplayMode: DisplayMode;
        passage: {
          id: number;
          text: string;
          timerMode: PassageTimerMode;
        } | null;
      })
    | null;
  currentPassage: {
    id: number;
    text: string;
    timerMode: PassageTimerMode;
    questionIndex: number;
    totalQuestions: number;
    timeLimitSeconds: number | null;
    effectiveDisplayMode: DisplayMode;
    subQuestions: RejoinQuestion[];
  } | null;
  questionStatsById: Record<string, QuestionStats>;
  leaderboard: LeaderboardEntry[];
  timeLeftSeconds: number | null;
  myScores: Record<string, number>;
  scoring: ScoringRules;
  scene: StageScene;
}

export interface JoinResponse {
  participantId: number;
  rejoinToken: string;
  sessionId: number;
}

export interface ResultOption extends OptionInfo {
  isCorrect: boolean;
  count: number;
  pointValue: number;
}

export interface QuestionResult {
  id: number;
  text: string;
  orderIndex: number;
  timeLimitSeconds: number;
  passageId: number | null;
  passageText: string | null;
  /** False when the session ended before this question's answers opened. */
  asked: boolean;
  options: ResultOption[];
  totalAnswers: number;
  poll: boolean;
}

export interface SessionResults {
  sessionId: number;
  quizId: number;
  eventId: number;
  quizTitle: string;
  startedAt: string | null;
  endedAt: string | null;
  participantCount: number;
  questionsAsked: number;
  leaderboard: LeaderboardEntry[];
  questions: QuestionResult[];
  players: PlayerResult[];
}

export interface PlayerAnswer {
  questionId: number;
  selectedOptionIds: number[];
  score: number;
  correct: boolean;
  answerTimeMs: number | null;
}

export interface PlayerResult {
  participantId: number;
  displayName: string;
  rank: number;
  score: number;
  correctCount: number;
  answeredCount: number;
  answers: PlayerAnswer[];
}

export interface EventStandings {
  eventId: number;
  rounds: Array<{
    quizId: number;
    quizTitle: string;
    sessionId: number;
    endedAt: string | null;
  }>;
  standings: Array<{
    rank: number;
    displayName: string;
    total: number;
    /** Follows `rounds`; null where the player sat a round out. */
    roundScores: Array<number | null>;
  }>;
}

export interface MyQuestionResult {
  questionId: number;
  questionText: string;
  orderIndex: number;
  questionType: QuestionType;
  passageId: number | null;
  passageText: string | null;
  asked: boolean;
  selectedOptionIds: number[];
  correctOptionIds: number[];
  options: Array<OptionInfo & { isCorrect: boolean; pointValue: number }>;
  isCorrect: boolean;
  pointsEarned: number;
  poll: boolean;
}

export interface MyResults {
  participantId: number;
  displayName: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  questionsAsked: number;
  rank: number;
  totalParticipants: number;
  questions: MyQuestionResult[];
  quizTitle: string;
}

/** Carries no time limit: that arrives with TIMER_START. */
export interface QuestionDisplayedMsg {
  event: "QUESTION_DISPLAYED";
  questionId: number;
  text: string;
  questionType: QuestionType;
  options: OptionInfo[];
  questionIndex: number;
  totalQuestions: number;
  passage: { id: number; text: string } | null;
  effectiveDisplayMode: DisplayMode;
  poll: boolean;
}

export interface PassageDisplayedMsg {
  event: "PASSAGE_DISPLAYED";
  passageId: number;
  passageText: string;
  timeLimitSeconds: number | null;
  subQuestions: Array<{
    questionId: number;
    text: string;
    questionType: QuestionType;
    options: OptionInfo[];
    poll: boolean;
  }>;
  questionIndex: number;
  totalQuestions: number;
  effectiveDisplayMode: DisplayMode;
}

export interface TimerStartMsg {
  event: "TIMER_START";
  questionId: number | null;
  passageId: number | null;
  timeLimitSeconds: number;
}

export interface QuestionFrozenMsg {
  event: "QUESTION_FROZEN";
  questionId: number;
}

export interface PassageFrozenMsg {
  event: "PASSAGE_FROZEN";
  passageId: number;
  subQuestionIds: number[];
}

/** `scores` is what each player who answered earned, by participant id. */
export interface QuestionReviewedMsg {
  event: "QUESTION_REVIEWED" | "SCORING_CORRECTED";
  questionId: number;
  correctOptionIds: number[];
  optionPoints: Record<string, number>;
  scores?: Record<string, number>;
}

export interface ParticipantLeaderboardMsg {
  event: "PARTICIPANT_LEADERBOARD";
  leaderboard: LeaderboardEntry[];
  totalParticipants: number;
}

export interface ParticipantJoinedMsg {
  event: "PARTICIPANT_JOINED";
  count: number;
  participantId: number;
  displayName: string;
}

export interface ParticipantLeftMsg {
  event: "PARTICIPANT_LEFT";
  count: number;
  participantId: number;
}

export interface SceneChangedMsg {
  event: "SCENE_CHANGED";
  scene: StageScene;
}

/** In BLIND mode `counts` arrives empty; CODE_DISPLAY sends no updates. */
export interface AnswerUpdateMsg {
  event: "ANSWER_UPDATE";
  questionId: number;
  counts: Record<string, number>;
  totalAnswered: number;
  totalParticipants: number;
  totalLockedIn: number;
}

/** The distribution a BLIND or CODE_DISPLAY question withheld, after grading. */
export interface AnswerRevealMsg {
  event: "ANSWER_REVEAL";
  questionId: number;
  counts: Record<string, number>;
  totalAnswered: number;
  totalParticipants: number;
}

export interface LeaderboardUpdateMsg {
  event: "LEADERBOARD_UPDATE";
  leaderboard: LeaderboardEntry[];
}

/** Bare on the question topic; with the final board on analytics. */
export interface SessionEndMsg {
  event: "SESSION_END";
  leaderboard?: LeaderboardEntry[];
  totalParticipants?: number;
}

export type SessionMessage =
  | QuestionDisplayedMsg
  | PassageDisplayedMsg
  | TimerStartMsg
  | QuestionFrozenMsg
  | PassageFrozenMsg
  | QuestionReviewedMsg
  | ParticipantLeaderboardMsg
  | ParticipantJoinedMsg
  | ParticipantLeftMsg
  | SceneChangedMsg
  | AnswerUpdateMsg
  | AnswerRevealMsg
  | LeaderboardUpdateMsg
  | SessionEndMsg;

export type AnswerAckMsg =
  | {
      event: "ANSWER_ACCEPTED";
      clientRequestId: string;
      questionId: number;
      lockedIn: boolean;
    }
  | {
      event: "ANSWER_REJECTED";
      clientRequestId: string;
      questionId: number;
      code: string;
      message: string;
      lockedIn: boolean;
    };
