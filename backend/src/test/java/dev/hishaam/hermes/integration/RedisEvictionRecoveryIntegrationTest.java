package dev.hishaam.hermes.integration;

import static org.assertj.core.api.Assertions.assertThat;

import dev.hishaam.hermes.support.BaseIntegrationTest;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** A healthy Redis never misses, so nothing else exercises the PostgreSQL fallbacks. */
class RedisEvictionRecoveryIntegrationTest extends BaseIntegrationTest {

  @Test
  void lobbyParticipantCountFallsBackToTheDatabaseAfterEviction() throws Exception {
    Auth organiser = organiser();
    long eventId = createEvent(organiser, "Eviction Lobby Event");
    long quizId = createQuiz(organiser, eventId, "Eviction Lobby Quiz");
    createSingleSelectQuestion(organiser, quizId, "Question", 1, 30);

    JsonNode session =
        postJson("/api/sessions", organiser, Map.of("quizId", quizId), 201).path("data");
    long sessionId = session.path("id").asLong();
    String joinCode = session.path("joinCode").asString();
    join(joinCode, "First");
    join(joinCode, "Second");

    assertThat(
            getJson("/api/sessions/" + sessionId + "/lobby", organiser, 200)
                .path("data")
                .path("participantCount")
                .asLong())
        .isEqualTo(2);

    flushRedis();

    JsonNode afterEviction =
        getJson("/api/sessions/" + sessionId + "/lobby", organiser, 200).path("data");
    assertThat(afterEviction.path("participantCount").asLong())
        .as("participants are still in PostgreSQL even when the Redis counter is gone")
        .isEqualTo(2);
    assertThat(afterEviction.path("status").asString()).isEqualTo("LOBBY");
    assertThat(afterEviction.path("joinCode").asString()).isEqualTo(joinCode);
  }

  @Test
  void hostSyncDegradesToADatabaseBackedViewWhenLiveStateIsGone() throws Exception {
    Auth organiser = organiser();
    long eventId = createEvent(organiser, "Eviction Host Event");
    long quizId = createQuiz(organiser, eventId, "Eviction Host Quiz");
    JsonNode question = createSingleSelectQuestion(organiser, quizId, "Question", 1, 30);
    long questionId = question.path("id").asLong();
    long correct = question.path("options").get(0).path("id").asLong();

    JsonNode session =
        postJson("/api/sessions", organiser, Map.of("quizId", quizId), 201).path("data");
    long sessionId = session.path("id").asLong();
    String token = join(session.path("joinCode").asString(), "Ada");

    postJson("/api/sessions/" + sessionId + "/start", organiser, Map.of(), 200);
    postJson("/api/sessions/" + sessionId + "/start-timer", organiser, Map.of(), 200);
    submitAnswer(sessionId, token, questionId, correct);

    flushRedis();

    JsonNode sync =
        getJson("/api/sessions/" + sessionId + "/host-sync", organiser, 200).path("data");
    assertThat(sync.path("status").asString())
        .as("the durable session row still knows the session is running")
        .isEqualTo("ACTIVE");
    assertThat(sync.path("participantCount").asLong()).isEqualTo(1);
    assertThat(sync.path("currentQuestion").isNull())
        .as("with live state gone there is no question to point at")
        .isTrue();
    assertThat(sync.path("currentPassage").isNull()).isTrue();
    assertThat(sync.path("questionStatsById")).isEmpty();
    assertThat(sync.path("leaderboard"))
        .as("standings are read from PostgreSQL, so they outlive the eviction")
        .hasSize(1);
    assertThat(sync.path("leaderboard").get(0).path("displayName").asString()).isEqualTo("Ada");
    assertThat(sync.path("timeLeftSeconds").isNull()).isTrue();
  }

  @Test
  void participantsStillRejoinWithTheirAnswerHistoryAfterEviction() throws Exception {
    Auth organiser = organiser();
    long eventId = createEvent(organiser, "Eviction Rejoin Event");
    long quizId = createQuiz(organiser, eventId, "Eviction Rejoin Quiz");
    JsonNode question = createSingleSelectQuestion(organiser, quizId, "Question", 1, 30);
    long questionId = question.path("id").asLong();
    long correct = question.path("options").get(0).path("id").asLong();

    JsonNode session =
        postJson("/api/sessions", organiser, Map.of("quizId", quizId), 201).path("data");
    long sessionId = session.path("id").asLong();
    String token = join(session.path("joinCode").asString(), "Ada");

    postJson("/api/sessions/" + sessionId + "/start", organiser, Map.of(), 200);
    postJson("/api/sessions/" + sessionId + "/start-timer", organiser, Map.of(), 200);
    submitAnswer(sessionId, token, questionId, correct);

    flushRedis();

    JsonNode rejoin =
        postJson(
                "/api/sessions/rejoin",
                null,
                Map.of("rejoinToken", token, "sessionId", sessionId),
                200)
            .path("data");
    assertThat(rejoin.path("status").asString()).isEqualTo("ACTIVE");
    assertThat(rejoin.path("alreadyAnswered"))
        .as("answers are durable, so the participant does not lose their progress")
        .hasSize(1);
    assertThat(rejoin.path("alreadyAnswered").get(0).asLong()).isEqualTo(questionId);
    assertThat(rejoin.path("currentQuestion").isNull()).isTrue();
    assertThat(rejoin.path("currentPassage").isNull()).isTrue();
    assertThat(rejoin.path("leaderboard")).isEmpty();
    assertThat(rejoin.path("sessionTitle").asString())
        .as("the snapshot is reloaded from the durable copy on a cache miss")
        .isEqualTo("Eviction Rejoin Quiz");
  }

  @Test
  void aSessionWhoseStateWasEvictedCanStillBeEndedAndProduceResults() throws Exception {
    Auth organiser = organiser();
    long eventId = createEvent(organiser, "Eviction End Event");
    long quizId = createQuiz(organiser, eventId, "Eviction End Quiz");
    JsonNode question = createSingleSelectQuestion(organiser, quizId, "Question", 1, 30);
    long questionId = question.path("id").asLong();
    long correct = question.path("options").get(0).path("id").asLong();

    JsonNode session =
        postJson("/api/sessions", organiser, Map.of("quizId", quizId), 201).path("data");
    long sessionId = session.path("id").asLong();
    String token = join(session.path("joinCode").asString(), "Ada");

    postJson("/api/sessions/" + sessionId + "/start", organiser, Map.of(), 200);
    postJson("/api/sessions/" + sessionId + "/start-timer", organiser, Map.of(), 200);
    submitAnswer(sessionId, token, questionId, correct);
    postJson("/api/sessions/" + sessionId + "/end-timer", organiser, Map.of(), 200);

    flushRedis();

    postJson("/api/sessions/" + sessionId + "/end", organiser, Map.of(), 200);
    assertThat(
            getJson("/api/sessions/" + sessionId + "/status", organiser, 200)
                .path("data")
                .asString())
        .isEqualTo("ENDED");

    JsonNode results =
        getJson("/api/sessions/" + sessionId + "/results", organiser, 200).path("data");
    assertThat(results.path("questions")).hasSize(1);
    assertThat(results.path("questions").get(0).path("totalAnswers").asLong()).isEqualTo(1);
    assertThat(results.path("leaderboard")).hasSize(1);
    assertThat(results.path("leaderboard").get(0).path("displayName").asString()).isEqualTo("Ada");
    assertThat(results.path("leaderboard").get(0).path("score").asLong())
        .as("grading happened before eviction and is persisted, not recomputed from Redis")
        .isEqualTo(10);
  }

  @Test
  void answersRecordedBeforeEvictionAreStillGradedWhenTheSessionEnds() throws Exception {
    Auth organiser = organiser();
    long eventId = createEvent(organiser, "Ungraded Event");
    long quizId = createQuiz(organiser, eventId, "Ungraded Quiz");
    JsonNode question = createSingleSelectQuestion(organiser, quizId, "Question", 1, 30);
    long questionId = question.path("id").asLong();
    long correct = question.path("options").get(0).path("id").asLong();

    JsonNode session =
        postJson("/api/sessions", organiser, Map.of("quizId", quizId), 201).path("data");
    long sessionId = session.path("id").asLong();
    String token = join(session.path("joinCode").asString(), "Ada");

    postJson("/api/sessions/" + sessionId + "/start", organiser, Map.of(), 200);
    postJson("/api/sessions/" + sessionId + "/start-timer", organiser, Map.of(), 200);
    submitAnswer(sessionId, token, questionId, correct);

    assertThat(
            getJson(
                    "/api/sessions/" + sessionId + "/my-results",
                    null,
                    Map.of("X-Rejoin-Token", token),
                    409)
                .path("error")
                .path("message")
                .asString())
        .isEqualTo("Session has not ended yet");
    assertThat(
            getJson("/api/sessions/" + sessionId + "/results", organiser, 409)
                .path("error")
                .path("message")
                .asString())
        .isEqualTo("Session has not ended yet");

    flushRedis();
    postJson("/api/sessions/" + sessionId + "/end", organiser, Map.of(), 200);

    JsonNode results =
        getJson("/api/sessions/" + sessionId + "/results", organiser, 200).path("data");
    assertThat(results.path("questions").get(0).path("totalAnswers").asLong())
        .as("the answer itself survived — it is recorded and counted")
        .isEqualTo(1);
    assertThat(results.path("leaderboard").get(0).path("score").asLong())
        .as("a correct answer submitted before the eviction must still score")
        .isEqualTo(10);

    JsonNode mine =
        getJson(
                "/api/sessions/" + sessionId + "/my-results",
                null,
                Map.of("X-Rejoin-Token", token),
                200)
            .path("data");
    assertThat(mine.path("score").asLong()).isEqualTo(10);
    assertThat(mine.path("questions").get(0).path("pointsEarned").asLong()).isEqualTo(10);
    assertThat(mine.path("questions").get(0).path("selectedOptionIds"))
        .as("the participant's selection is still shown back to them")
        .hasSize(1);
  }

  /**
   * The session row points at the block's last sub-question, so recovery has to grade every one,
   * not just that.
   */
  @Test
  void anEvictedPassageBlockIsGradedInFullWhenTheSessionEnds() throws Exception {
    Auth organiser = organiser();
    long eventId = createEvent(organiser, "Eviction Passage Event");
    long quizId = createQuiz(organiser, eventId, "Eviction Passage Quiz");

    JsonNode passage =
        postJson(
                "/api/quizzes/" + quizId + "/passages",
                organiser,
                Map.of(
                    "text",
                    "Passage interrupted by an eviction.",
                    "orderIndex",
                    1,
                    "timerMode",
                    "ENTIRE_PASSAGE",
                    "timeLimitSeconds",
                    120,
                    "subQuestions",
                    List.of(
                        Map.of(
                            "text",
                            "First sub",
                            "orderIndex",
                            0,
                            "questionType",
                            "SINGLE_SELECT",
                            "options",
                            options("Right", 0, 6, "Wrong", 1, 0)),
                        Map.of(
                            "text",
                            "Second sub",
                            "orderIndex",
                            1,
                            "questionType",
                            "SINGLE_SELECT",
                            "options",
                            options("Right", 0, 4, "Wrong", 1, 0)))),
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
    String token = join(session.path("joinCode").asString(), "Ada");

    postJson("/api/sessions/" + sessionId + "/start", organiser, Map.of(), 200);
    postJson("/api/sessions/" + sessionId + "/start-timer", organiser, Map.of(), 200);
    submitAnswer(sessionId, token, firstSubId, firstCorrect);
    submitAnswer(sessionId, token, secondSubId, secondCorrect);

    flushRedis();
    postJson("/api/sessions/" + sessionId + "/end", organiser, Map.of(), 200);

    JsonNode results =
        getJson("/api/sessions/" + sessionId + "/results", organiser, 200).path("data");
    assertThat(results.path("leaderboard").get(0).path("score").asLong())
        .as("every sub-question of the evicted block must be graded, not just the last one")
        .isEqualTo(10);
  }

  private String join(String joinCode, String displayName) throws Exception {
    return postJson(
            "/api/sessions/join",
            null,
            Map.of("joinCode", joinCode, "displayName", displayName),
            200)
        .path("data")
        .path("rejoinToken")
        .asString();
  }

  private void submitAnswer(long sessionId, String token, long questionId, long optionId)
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
