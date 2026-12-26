/**
 * Keys in localStorage: hermes_session_{id} (a host's join code), and
 * hermes_rejoin_{id}, hermes_name_{id} and hermes_code_{id} (a player's token,
 * name and the code they used). Every access is guarded: storage can be
 * disabled or full.
 */

const JOIN_CODE = "hermes_session_";
const REJOIN_TOKEN = "hermes_rejoin_";
const DISPLAY_NAME = "hermes_name_";
const PLAYER_CODE = "hermes_code_";

type SessionId = string | number;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Nothing to do: the session still works, it just won't be remembered.
  }
}

function remove(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing to do either.
  }
}

export function getStoredJoinCode(sessionId: SessionId): string {
  return read(`${JOIN_CODE}${sessionId}`) ?? "";
}

export function storeJoinCode(sessionId: SessionId, joinCode: string) {
  write(`${JOIN_CODE}${sessionId}`, joinCode);
}

export function getStoredRejoinToken(sessionId: SessionId): string | null {
  return read(`${REJOIN_TOKEN}${sessionId}`);
}

export function getStoredDisplayName(sessionId: SessionId): string | null {
  return read(`${DISPLAY_NAME}${sessionId}`);
}

export function storePlayer(
  sessionId: SessionId,
  rejoinToken: string,
  displayName: string,
  joinCode: string,
) {
  write(`${REJOIN_TOKEN}${sessionId}`, rejoinToken);
  write(`${DISPLAY_NAME}${sessionId}`, displayName);
  write(`${PLAYER_CODE}${sessionId}`, joinCode);
}

export function forgetPlayer(sessionId: SessionId) {
  remove(`${REJOIN_TOKEN}${sessionId}`);
  remove(`${DISPLAY_NAME}${sessionId}`);
  remove(`${PLAYER_CODE}${sessionId}`);
}

export interface JoinedSession {
  sessionId: string;
  token: string;
  /** Null for a session joined before codes were remembered. */
  joinCode: string | null;
}

/** Sessions this device has joined, newest first: session ids only go up. */
export function listJoinedSessions(): JoinedSession[] {
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(REJOIN_TOKEN))
      .flatMap((key) => {
        const token = localStorage.getItem(key);
        const sessionId = key.slice(REJOIN_TOKEN.length);
        return token
          ? [{ sessionId, token, joinCode: read(`${PLAYER_CODE}${sessionId}`) }]
          : [];
      })
      .toSorted((a, b) => Number(b.sessionId) - Number(a.sessionId));
  } catch {
    return [];
  }
}
