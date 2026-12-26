import { api } from "@/lib/api";
import type { SessionStatus } from "@/lib/types";
import type {
  HostSessionSync,
  JoinResponse,
  LobbySnapshot,
  MyResults,
  RejoinResponse,
  SessionResults,
  StageScene,
} from "./session-types";

type Id = number | string;

/*
 * Results are refused with 409 until ENDED is committed. SESSION_END is sent
 * only after that, so this is a safety net.
 */
const NOT_ENDED_YET = [409];

export const sessionsApi = {
  create: (quizId: number) =>
    api.post<{ id: number; joinCode: string }>("/api/sessions", { quizId }),
  start: (id: Id) => api.post<void>(`/api/sessions/${id}/start`),
  startTimer: (id: Id) => api.post<void>(`/api/sessions/${id}/start-timer`),
  endTimer: (id: Id) => api.post<void>(`/api/sessions/${id}/end-timer`),
  next: (id: Id) => api.post<void>(`/api/sessions/${id}/next`),
  end: (id: Id) => api.post<void>(`/api/sessions/${id}/end`),
  abandon: (id: Id) => api.delete(`/api/sessions/${id}`),
  removePlayer: (id: Id, participantId: number) =>
    api.delete(`/api/sessions/${id}/participants/${participantId}`),
  setScene: (id: Id, scene: StageScene) =>
    api.put<void>(`/api/sessions/${id}/scene`, { scene }),
  hostSync: (id: Id) =>
    api.get<HostSessionSync>(`/api/sessions/${id}/host-sync`),
  lobby: (id: Id) => api.get<LobbySnapshot>(`/api/sessions/${id}/lobby`),
  status: (id: Id) => api.get<SessionStatus>(`/api/sessions/${id}/status`),
  results: (id: Id) =>
    api.get<SessionResults>(`/api/sessions/${id}/results`, {
      retryOn: NOT_ENDED_YET,
    }),
  correctScoring: (
    id: Id,
    questionId: number,
    options: Array<{ optionId: number; pointValue: number }>,
  ) =>
    api.patch<void>(`/api/sessions/${id}/questions/${questionId}/scoring`, {
      options,
    }),

  join: (joinCode: string, displayName: string) =>
    api.post<JoinResponse>(
      "/api/sessions/join",
      { joinCode, displayName },
      { skipAuth: true },
    ),
  rejoin: (sessionId: Id, rejoinToken: string) =>
    api.post<RejoinResponse>(
      "/api/sessions/rejoin",
      { sessionId: Number(sessionId), rejoinToken },
      { skipAuth: true },
    ),
  submitAnswer: (
    sessionId: Id,
    body: {
      rejoinToken: string;
      questionId: number;
      selectedOptionIds: number[];
    },
  ) =>
    api.post<void>(`/api/sessions/${sessionId}/answers`, body, {
      skipAuth: true,
    }),
  lockIn: (sessionId: Id, body: { rejoinToken: string; questionId: number }) =>
    api.post<void>(`/api/sessions/${sessionId}/lock-in`, body, {
      skipAuth: true,
    }),
  myResults: (sessionId: Id, rejoinToken: string) =>
    api.get<MyResults>(`/api/sessions/${sessionId}/my-results`, {
      skipAuth: true,
      headers: { "X-Rejoin-Token": rejoinToken },
      retryOn: NOT_ENDED_YET,
    }),
};
