package dev.hishaam.hermes.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import dev.hishaam.hermes.exception.AppException;
import dev.hishaam.hermes.service.session.SessionEngine;
import dev.hishaam.hermes.support.BaseIntegrationTest;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

/**
 * Integration tests for lifecycle guardrails on sessions.
 *
 * <p>This suite focuses on invalid or out-of-order transitions: creation rules, double-starts,
 * timer state checks, and automatic session ending when the final question is completed.
 */
class SessionLifecycleGuardsIntegrationTest extends BaseIntegrationTest {

  /** Injected so tests can reach the engine the way a Quartz timeout job does — directly. */
  @Autowired private SessionEngine engine;

  /**
   * Verifies that session creation and lifecycle transitions are rejected when the quiz is empty or
   * when the host attempts to move the session out of order.
   */
  @Test
  void sessionRejectsCreationWithoutQuestionsAndOutOfOrderTransitions() throws Exception {
    Auth organiser = organiser();
    long emptyEventId = createEvent(organiser, "Empty Quiz Event");
    long emptyQuizId = createQuiz(organiser, emptyEventId, "Empty Quiz");
    JsonNode emptyQuiz = postJson("/api/sessions", organiser, Map.of("quizId", emptyQuizId), 400);
    assertThat(emptyQuiz.path("error").path("message").asString())
        .isEqualTo("Quiz must have at least one question");

    long eventId = createEvent(organiser, "Transitions Event");
    long quizId = createQuiz(organiser, eventId, "Transitions Quiz");
    createSingleSelectQuestion(organiser, quizId, "Only question", 1, 30);

    JsonNode session =
        postJson("/api/sessions", organiser, Map.of("quizId", quizId), 201).path("data");
    long sessionId = session.path("id").asLong();
    String joinCode = session.path("joinCode").asString();

    postJson("/api/sessions/" + sessionId + "/start", organiser, Map.of(), 200);
    JsonNode doubleStart =
        postJson("/api/sessions/" + sessionId + "/start", organiser, Map.of(), 409);
    assertThat(doubleStart.path("error").path("message").asString())
        .isEqualTo("Session is not in LOBBY state");

    JsonNode joinAfterStart =
        postJson(
            "/api/sessions/join", null, Map.of("joinCode", joinCode, "displayName", "Late"), 200);
    assertThat(joinAfterStart.path("data").path("sessionId").asLong()).isEqualTo(sessionId);

    JsonNode endTimerWhileDisplayed =
        postJson("/api/sessions/" + sessionId + "/end-timer", organiser, Map.of(), 409);
    assertThat(endTimerWhileDisplayed.path("error").path("message").asString())
        .isEqualTo("Timer can only be ended while question is in TIMED state");

    JsonNode advanceWhileDisplayed =
        postJson("/api/sessions/" + sessionId + "/next", organiser, Map.of(), 409);
    assertThat(advanceWhileDisplayed.path("error").path("message").asString())
        .isEqualTo("Cannot advance: current question is not in REVIEWING state");

    postJson("/api/sessions/" + sessionId + "/start-timer", organiser, Map.of(), 200);
    JsonNode doubleStartTimer =
        postJson("/api/sessions/" + sessionId + "/start-timer", organiser, Map.of(), 409);
    assertThat(doubleStartTimer.path("error").path("message").asString())
        .isEqualTo("Timer can only be started when question is in DISPLAYED state");
  }

  /**
   * Verifies that advancing past the final reviewed question closes the session and produces final
   * results instead of leaving the session stranded.
   */
  @Test
  void advancingPastTheFinalReviewedQuestionEndsTheSession() throws Exception {
    Auth organiser = organiser();
    long eventId = createEvent(organiser, "Auto End Event");
    long quizId = createQuiz(organiser, eventId, "Auto End Quiz");
    JsonNode question = createSingleSelectQuestion(organiser, quizId, "Final question", 1, 30);
    long questionId = question.path("id").asLong();
    long correctOptionId = question.path("options").get(0).path("id").asLong();

    JsonNode session =
        postJson("/api/sessions", organiser, Map.of("quizId", quizId), 201).path("data");
    long sessionId = session.path("id").asLong();
    JsonNode participant =
        postJson(
                "/api/sessions/join",
                null,
                Map.of("joinCode", session.path("joinCode").asString(), "displayName", "Ada"),
                200)
            .path("data");
    String rejoinToken = participant.path("rejoinToken").asString();

    postJson("/api/sessions/" + sessionId + "/start", organiser, Map.of(), 200);
    postJson("/api/sessions/" + sessionId + "/start-timer", organiser, Map.of(), 200);
    postJson(
        "/api/sessions/" + sessionId + "/answers",
        null,
        Map.of(
            "rejoinToken",
            rejoinToken,
            "questionId",
            questionId,
            "selectedOptionIds",
            List.of(correctOptionId)),
        200);
    postJson("/api/sessions/" + sessionId + "/end-timer", organiser, Map.of(), 200);

    postJson("/api/sessions/" + sessionId + "/next", organiser, Map.of(), 200);

    assertThat(
            getJson("/api/sessions/" + sessionId + "/status", organiser, 200)
                .path("data")
                .asString())
        .isEqualTo("ENDED");
    JsonNode results =
        getJson("/api/sessions/" + sessionId + "/results", organiser, 200).path("data");
    assertThat(results.path("participantCount").asLong()).isEqualTo(1);
    assertThat(results.path("leaderboard").get(0).path("displayName").asString()).isEqualTo("Ada");
    assertThat(results.path("leaderboard").get(0).path("score").asLong()).isEqualTo(10);
  }

  /**
   * Verifies that ending a session while a question is still timed freezes the live answer state,
   * grades the question, and exposes the stored result to the participant.
   */
  @Test
  void endingSessionWhileQuestionIsTimedFreezesAndGradesUnlockedAnswers() throws Exception {
    Auth organiser = organiser();
    long eventId = createEvent(organiser, "Abrupt End Event");
    long quizId = createQuiz(organiser, eventId, "Abrupt End Quiz");
    JsonNode question = createSingleSelectQuestion(organiser, quizId, "Interrupted", 1, 30);
    long questionId = question.path("id").asLong();
    long correctOptionId = question.path("options").get(0).path("id").asLong();

    JsonNode session =
        postJson("/api/sessions", organiser, Map.of("quizId", quizId), 201).path("data");
    long sessionId = session.path("id").asLong();
    JsonNode participant =
        postJson(
                "/api/sessions/join",
                null,
                Map.of("joinCode", session.path("joinCode").asString(), "displayName", "Ada"),
                200)
            .path("data");
    String rejoinToken = participant.path("rejoinToken").asString();

    postJson("/api/sessions/" + sessionId + "/start", organiser, Map.of(), 200);
    postJson("/api/sessions/" + sessionId + "/start-timer", organiser, Map.of(), 200);
    // Ada answers but never locks in; the host ends the session mid-timer
    postJson(
        "/api/sessions/" + sessionId + "/answers",
        null,
        Map.of(
            "rejoinToken",
            rejoinToken,
            "questionId",
            questionId,
            "selectedOptionIds",
            List.of(correctOptionId)),
        200);
    postJson("/api/sessions/" + sessionId + "/end", organiser, Map.of(), 200);

    assertThat(
            getJson("/api/sessions/" + sessionId + "/status", organiser, 200)
                .path("data")
                .asString())
        .isEqualTo("ENDED");
    JsonNode results =
        getJson("/api/sessions/" + sessionId + "/results", organiser, 200).path("data");
    assertThat(results.path("questions").get(0).path("totalAnswers").asLong()).isEqualTo(1);
    assertThat(results.path("leaderboard").get(0).path("displayName").asString()).isEqualTo("Ada");
    assertThat(results.path("leaderboard").get(0).path("score").asLong()).isEqualTo(10);

    JsonNode myResults =
        getJson(
                "/api/sessions/" + sessionId + "/my-results",
                null,
                Map.of("X-Rejoin-Token", rejoinToken),
                200)
            .path("data");
    assertThat(myResults.path("questions").get(0).path("pointsEarned").asInt()).isEqualTo(10);
  }

  /**
   * Verifies that only the session owner can drive control endpoints and that failed attempts do
   * not disturb the active session state.
   */
  @Test
  void sessionControlEndpointsRejectOrganisersWhoDoNotOwnTheSession() throws Exception {
    Auth owner = organiser();
    Auth intruder = organiser();
    long eventId = createEvent(owner, "Owned Event");
    long quizId = createQuiz(owner, eventId, "Owned Quiz");
    createSingleSelectQuestion(owner, quizId, "Question", 1, 30);

    JsonNode session = postJson("/api/sessions", owner, Map.of("quizId", quizId), 201).path("data");
    long sessionId = session.path("id").asLong();

    JsonNode forbiddenStart =
        postJson("/api/sessions/" + sessionId + "/start", intruder, Map.of(), 403);
    assertThat(forbiddenStart.path("error").path("code").asString()).isEqualTo("FORBIDDEN");
    assertThat(forbiddenStart.path("error").path("message").asString()).isEqualTo("Access denied");

    JsonNode forbiddenSync = getJson("/api/sessions/" + sessionId + "/host-sync", intruder, 403);
    assertThat(forbiddenSync.path("error").path("code").asString()).isEqualTo("FORBIDDEN");

    JsonNode forbiddenEnd =
        postJson("/api/sessions/" + sessionId + "/end", intruder, Map.of(), 403);
    assertThat(forbiddenEnd.path("error").path("code").asString()).isEqualTo("FORBIDDEN");

    // The failed attempts must not have disturbed the session: the owner can still run it
    postJson("/api/sessions/" + sessionId + "/start", owner, Map.of(), 200);
    assertThat(
            getJson("/api/sessions/" + sessionId + "/status", owner, 200).path("data").asString())
        .isEqualTo("ACTIVE");
  }

  /**
   * Verifies the engine's own entry guards, which a late Quartz job reaches directly rather than
   * through the authorised host endpoints. A timeout that fires after the host already closed the
   * question must not re-freeze or re-grade it, and one that fires before the session is running
   * must do nothing at all.
   */
  @Test
  void engineIgnoresTimerExpiryThatArrivesAfterTheQuestionHasAlreadyClosed() throws Exception {
    Auth organiser = organiser();
    long eventId = createEvent(organiser, "Late Firing Event");
    long quizId = createQuiz(organiser, eventId, "Late Firing Quiz");
    JsonNode question = createSingleSelectQuestion(organiser, quizId, "Only question", 1, 30);
    long questionId = question.path("id").asLong();

    long sessionId =
        postJson("/api/sessions", organiser, Map.of("quizId", quizId), 201)
            .path("data")
            .path("id")
            .asLong();

    // Before the session starts, Redis still says LOBBY: both engine entry points must no-op.
    assertThatCode(() -> engine.advanceSessionInternal(sessionId)).doesNotThrowAnyException();
    assertThatCode(() -> engine.onTimerExpired(sessionId)).doesNotThrowAnyException();
    assertThat(
            getJson("/api/sessions/" + sessionId + "/status", organiser, 200)
                .path("data")
                .asString())
        .isEqualTo("LOBBY");
    assertThatThrownBy(() -> engine.startTimerInternal(sessionId))
        .isInstanceOf(AppException.class)
        .hasMessage("Session is not active");

    postJson("/api/sessions/" + sessionId + "/start", organiser, Map.of(), 200);
    postJson("/api/sessions/" + sessionId + "/start-timer", organiser, Map.of(), 200);
    postJson("/api/sessions/" + sessionId + "/end-timer", organiser, Map.of(), 200);

    JsonNode reviewing =
        getJson("/api/sessions/" + sessionId + "/host-sync", organiser, 200).path("data");
    assertThat(reviewing.path("questionLifecycle").asString()).isEqualTo("REVIEWING");

    // The Quartz job for this question now fires late — the question is no longer TIMED.
    engine.onTimerExpired(sessionId);

    JsonNode afterLateFiring =
        getJson("/api/sessions/" + sessionId + "/host-sync", organiser, 200).path("data");
    assertThat(afterLateFiring.path("questionLifecycle").asString())
        .as("a late timer expiry must leave the reviewed question untouched")
        .isEqualTo("REVIEWING");
    assertThat(afterLateFiring.path("currentQuestion").path("id").asLong()).isEqualTo(questionId);

    // Starting the timer again on a reviewed question is still refused.
    assertThatThrownBy(() -> engine.startTimerInternal(sessionId))
        .isInstanceOf(AppException.class)
        .hasMessage("Timer can only be started when question is in DISPLAYED state");
  }

  /**
   * Verifies that a host who abandons the plan and ends a session that never left the lobby gets a
   * clean ENDED session, with no question events broadcast to participants who never saw one.
   */
  @Test
  void endingASessionThatNeverStartedClosesItWithoutBroadcastingQuestionEvents() throws Exception {
    Auth organiser = organiser();
    long eventId = createEvent(organiser, "Never Started Event");
    long quizId = createQuiz(organiser, eventId, "Never Started Quiz");
    createSingleSelectQuestion(organiser, quizId, "Never asked", 1, 30);

    JsonNode session =
        postJson("/api/sessions", organiser, Map.of("quizId", quizId), 201).path("data");
    long sessionId = session.path("id").asLong();
    postJson(
        "/api/sessions/join",
        null,
        Map.of("joinCode", session.path("joinCode").asString(), "displayName", "Waiting"),
        200);

    postJson("/api/sessions/" + sessionId + "/end", organiser, Map.of(), 200);

    assertThat(
            getJson("/api/sessions/" + sessionId + "/status", organiser, 200)
                .path("data")
                .asString())
        .isEqualTo("ENDED");

    JsonNode results =
        getJson("/api/sessions/" + sessionId + "/results", organiser, 200).path("data");
    assertThat(results.path("questions")).hasSize(1);
    assertThat(results.path("questions").get(0).path("totalAnswers").asLong()).isZero();
    assertThat(results.path("leaderboard")).hasSize(1);
    assertThat(results.path("leaderboard").get(0).path("score").asLong()).isZero();
  }

  /**
   * Verifies that ending a session while an ENTIRE_PASSAGE block is still counting down freezes and
   * grades the whole block, so answers submitted right before the host stopped still score.
   */
  @Test
  void endingDuringATimedPassageFreezesAndGradesEverySubQuestion() throws Exception {
    Auth organiser = organiser();
    long eventId = createEvent(organiser, "Ended Mid Passage Event");
    long quizId = createQuiz(organiser, eventId, "Ended Mid Passage Quiz");

    JsonNode passage =
        postJson(
                "/api/quizzes/" + quizId + "/passages",
                organiser,
                Map.of(
                    "text",
                    "Passage cut short by the host.",
                    "orderIndex",
                    1,
                    "timerMode",
                    "ENTIRE_PASSAGE",
                    "timeLimitSeconds",
                    120,
                    "subQuestions",
                    List.of(
                        subQuestion("First sub", 0, "Right", 6, "Wrong", 0),
                        subQuestion("Second sub", 1, "Right", 4, "Wrong", 0))),
                201)
            .path("data");
    long firstSubId = passage.path("subQuestions").get(0).path("id").asLong();
    long firstCorrect =
        passage.path("subQuestions").get(0).path("options").get(0).path("id").asLong();
    long secondSubId = passage.path("subQuestions").get(1).path("id").asLong();
    long secondCorrect =
        passage.path("subQuestions").get(1).path("options").get(0).path("id").asLong();

    JsonNode session =
        postJson("/api/sessions", organiser, Map.of("quizId", quizId), 201).path("data");
    long sessionId = session.path("id").asLong();
    String token =
        postJson(
                "/api/sessions/join",
                null,
                Map.of("joinCode", session.path("joinCode").asString(), "displayName", "Ada"),
                200)
            .path("data")
            .path("rejoinToken")
            .asString();

    postJson("/api/sessions/" + sessionId + "/start", organiser, Map.of(), 200);
    postJson("/api/sessions/" + sessionId + "/start-timer", organiser, Map.of(), 200);
    answer(sessionId, token, firstSubId, firstCorrect);
    answer(sessionId, token, secondSubId, secondCorrect);

    // The host stops the session with 120s still on the clock.
    postJson("/api/sessions/" + sessionId + "/end", organiser, Map.of(), 200);

    JsonNode results =
        getJson("/api/sessions/" + sessionId + "/results", organiser, 200).path("data");
    assertThat(results.path("leaderboard").get(0).path("score").asLong())
        .as("both sub-questions of the interrupted passage must still be graded")
        .isEqualTo(10);
    assertThat(results.path("questions")).hasSize(2);
    assertThat(results.path("questions").get(0).path("totalAnswers").asLong()).isEqualTo(1);
    assertThat(results.path("questions").get(1).path("totalAnswers").asLong()).isEqualTo(1);
  }

  /**
   * Verifies that host-sync on a finished session reports it as ENDED and stops advertising a live
   * question or in-progress leaderboard.
   */
  @Test
  void hostSyncOnAnEndedSessionReportsNoLiveQuestionOrLeaderboard() throws Exception {
    Auth organiser = organiser();
    long eventId = createEvent(organiser, "Ended Sync Event");
    long quizId = createQuiz(organiser, eventId, "Ended Sync Quiz");
    createSingleSelectQuestion(organiser, quizId, "Question", 1, 30);

    long sessionId =
        postJson("/api/sessions", organiser, Map.of("quizId", quizId), 201)
            .path("data")
            .path("id")
            .asLong();
    postJson("/api/sessions/" + sessionId + "/start", organiser, Map.of(), 200);
    postJson("/api/sessions/" + sessionId + "/end", organiser, Map.of(), 200);

    JsonNode sync =
        getJson("/api/sessions/" + sessionId + "/host-sync", organiser, 200).path("data");
    assertThat(sync.path("status").asString()).isEqualTo("ENDED");
    assertThat(sync.path("currentQuestion").isNull()).isTrue();
    assertThat(sync.path("currentPassage").isNull()).isTrue();
    assertThat(sync.path("leaderboard"))
        .as("the live leaderboard is only served while the session is running")
        .isEmpty();
  }

  private static Map<String, Object> subQuestion(
      String text, int orderIndex, String right, int rightPoints, String wrong, int wrongPoints) {
    return Map.of(
        "text",
        text,
        "orderIndex",
        orderIndex,
        "questionType",
        "SINGLE_SELECT",
        "options",
        options(right, 0, rightPoints, wrong, 1, wrongPoints));
  }

  private void answer(long sessionId, String token, long questionId, long optionId)
      throws Exception {
    postJson(
        "/api/sessions/" + sessionId + "/answers",
        null,
        Map.of(
            "rejoinToken", token,
            "questionId", questionId,
            "selectedOptionIds", List.of(optionId)),
        200);
  }
}
