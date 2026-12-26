package dev.hishaam.hermes.integration;

import static org.assertj.core.api.Assertions.assertThat;

import dev.hishaam.hermes.support.BaseIntegrationTest;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/**
 * Every other suite sends fully populated payloads; these send the minimum the validator accepts.
 */
class ApiDefaultsIntegrationTest extends BaseIntegrationTest {

  @Test
  void quizOmittingOrderIndexAndDisplayModeFallsBackToZeroAndBlind() throws Exception {
    Auth owner = organiser();
    long eventId = createEvent(owner, "Defaults Event");

    JsonNode created =
        postJson("/api/events/" + eventId + "/quizzes", owner, Map.of("title", "Bare Quiz"), 201)
            .path("data");
    assertThat(created.path("orderIndex").asInt()).isZero();
    assertThat(created.path("displayMode").asString()).isEqualTo("BLIND");

    long quizId = created.path("id").asLong();
    JsonNode reset =
        putJson("/api/quizzes/" + quizId, owner, Map.of("title", "Still Bare"), 200).path("data");
    assertThat(reset.path("orderIndex").asInt()).isZero();
    assertThat(reset.path("displayMode").asString()).isEqualTo("BLIND");
  }

  @Test
  void questionOmittingOrderIndexTypeAndOptionOrderingUsesPositionalDefaults() throws Exception {
    Auth owner = organiser();
    long eventId = createEvent(owner, "Question Defaults Event");
    long quizId = createQuiz(owner, eventId, "Question Defaults Quiz");

    JsonNode created =
        postJson(
                "/api/quizzes/" + quizId + "/questions",
                owner,
                Map.of(
                    "text",
                    "Bare question",
                    "timeLimitSeconds",
                    20,
                    "options",
                    unorderedOptions("Right", 10, "Wrong", 0)),
                201)
            .path("data");

    assertThat(created.path("orderIndex").asInt()).isZero();
    assertThat(created.path("questionType").asString()).isEqualTo("SINGLE_SELECT");
    assertThat(created.path("options").get(0).path("orderIndex").asInt()).isZero();
    assertThat(created.path("options").get(1).path("orderIndex").asInt()).isEqualTo(1);

    long questionId = created.path("id").asLong();
    JsonNode updated =
        putJson(
                "/api/questions/" + questionId,
                owner,
                Map.of(
                    "text",
                    "Bare question, edited",
                    "timeLimitSeconds",
                    25,
                    "options",
                    unorderedOptions("Still right", 10, "Still wrong", 0)),
                200)
            .path("data");
    assertThat(updated.path("orderIndex").asInt()).isZero();
    assertThat(updated.path("questionType").asString()).isEqualTo("SINGLE_SELECT");
    assertThat(updated.path("options")).hasSize(2);
    assertThat(updated.path("options").get(0).path("text").asString()).isEqualTo("Still right");
  }

  @Test
  void passageOmittingTimerModeDefaultsToPerSubQuestionAndRequiresSubQuestionTimers()
      throws Exception {
    Auth owner = organiser();
    long eventId = createEvent(owner, "Passage Defaults Event");
    long quizId = createQuiz(owner, eventId, "Passage Defaults Quiz");

    JsonNode created =
        postJson(
                "/api/quizzes/" + quizId + "/passages",
                owner,
                Map.of(
                    "text",
                    "Bare passage",
                    "subQuestions",
                    List.of(timedSubQuestion("Sub with its own timer", 15))),
                201)
            .path("data");

    assertThat(created.path("orderIndex").asInt()).isZero();
    assertThat(created.path("timerMode").asString()).isEqualTo("PER_SUB_QUESTION");
    assertThat(created.path("timeLimitSeconds").isNull())
        .as("a PER_SUB_QUESTION passage must not carry a passage-level timer")
        .isTrue();
    assertThat(created.path("subQuestions").get(0).path("timeLimitSeconds").asInt()).isEqualTo(15);

    JsonNode missingTimer =
        postJson(
            "/api/quizzes/" + quizId + "/passages",
            owner,
            Map.of(
                "text",
                "Untimed sub-questions",
                "orderIndex",
                1,
                "subQuestions",
                List.of(untimedSubQuestion("Sub without a timer"))),
            400);
    assertThat(missingTimer.path("error").path("message").asString())
        .isEqualTo("PER_SUB_QUESTION passage sub-questions must define timeLimitSeconds");
  }

  @Test
  void passageUpdateOmittingTimerModeClearsTheEntirePassageTimer() throws Exception {
    Auth owner = organiser();
    long eventId = createEvent(owner, "Passage Update Event");
    long quizId = createQuiz(owner, eventId, "Passage Update Quiz");

    long passageId =
        postJson(
                "/api/quizzes/" + quizId + "/passages",
                owner,
                Map.of(
                    "text",
                    "Timed block",
                    "orderIndex",
                    1,
                    "timerMode",
                    "ENTIRE_PASSAGE",
                    "timeLimitSeconds",
                    90,
                    "subQuestions",
                    List.of(timedSubQuestion("Sub with explicit timer", 12))),
                201)
            .path("data")
            .path("id")
            .asLong();

    JsonNode relaxed =
        putJson("/api/passages/" + passageId, owner, Map.of("text", "Untimed block"), 200)
            .path("data");
    assertThat(relaxed.path("orderIndex").asInt()).isZero();
    assertThat(relaxed.path("timerMode").asString()).isEqualTo("PER_SUB_QUESTION");
    assertThat(relaxed.path("timeLimitSeconds").isNull()).isTrue();
  }

  @Test
  void standaloneQuestionsRequireATimerAndAreFrozenOnceASessionExists() throws Exception {
    Auth owner = organiser();
    long eventId = createEvent(owner, "Question Rules Event");
    long quizId = createQuiz(owner, eventId, "Question Rules Quiz");

    JsonNode missingTimer =
        postJson(
            "/api/quizzes/" + quizId + "/questions",
            owner,
            Map.of("text", "No timer", "options", unorderedOptions("Right", 10, "Wrong", 0)),
            400);
    assertThat(missingTimer.path("error").path("message").asString())
        .isEqualTo("Questions must define timeLimitSeconds");

    long questionId =
        createSingleSelectQuestion(owner, quizId, "Editable for now", 1, 20).path("id").asLong();
    postJson("/api/sessions", owner, Map.of("quizId", quizId), 201);

    JsonNode locked =
        putJson(
            "/api/questions/" + questionId,
            owner,
            Map.of(
                "text",
                "Edited mid-session",
                "orderIndex",
                1,
                "timeLimitSeconds",
                20,
                "questionType",
                "SINGLE_SELECT",
                "options",
                options("Right", 0, 10, "Wrong", 1, 0)),
            409);
    assertThat(locked.path("error").path("message").asString())
        .isEqualTo("Quiz has an active session and cannot be edited.");
  }

  private static Object unorderedOptions(String a, int aPoints, String b, int bPoints) {
    return List.of(
        Map.of("text", a, "pointValue", aPoints), Map.of("text", b, "pointValue", bPoints));
  }

  private static Map<String, Object> timedSubQuestion(String text, int seconds) {
    return Map.of(
        "text",
        text,
        "orderIndex",
        0,
        "timeLimitSeconds",
        seconds,
        "questionType",
        "SINGLE_SELECT",
        "options",
        options("Right", 0, 10, "Wrong", 1, 0));
  }

  private static Map<String, Object> untimedSubQuestion(String text) {
    return Map.of(
        "text",
        text,
        "orderIndex",
        0,
        "questionType",
        "SINGLE_SELECT",
        "options",
        options("Right", 0, 10, "Wrong", 1, 0));
  }
}
