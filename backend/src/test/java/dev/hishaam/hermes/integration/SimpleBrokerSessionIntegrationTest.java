package dev.hishaam.hermes.integration;

import static org.assertj.core.api.Assertions.assertThat;

import dev.hishaam.hermes.support.BaseIntegrationTest;
import java.util.List;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.messaging.simp.broker.SimpleBrokerMessageHandler;
import org.springframework.messaging.simp.stomp.StompBrokerRelayMessageHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.test.context.TestPropertySource;
import org.springframework.web.socket.messaging.WebSocketStompClient;
import tools.jackson.databind.JsonNode;

/**
 * Integration tests for running without an external STOMP broker.
 *
 * <p>{@code app.stomp.broker.mode=simple} swaps the RabbitMQ relay for Spring's in-process broker,
 * which is what a single-instance deployment actually needs. The rest of the suite pins the relay,
 * so this class is what proves the other half of that switch really works end to end.
 *
 * <p>It is deliberately a full session flow rather than a smoke test, because the failure mode is
 * silent: {@code SessionEventPublisher} starts with the broker marked unavailable and only opens up
 * on a {@code BrokerAvailabilityEvent}. If the simple broker did not raise that event, every
 * publish would be dropped and the app would look healthy while participants saw nothing.
 */
@TestPropertySource(properties = "app.stomp.broker.mode=simple")
class SimpleBrokerSessionIntegrationTest extends BaseIntegrationTest {

  @Autowired private ApplicationContext applicationContext;

  /**
   * Verifies that this class really runs on the in-process broker. Every other test here passes on
   * either broker, so if the base class's relay pin ever outranked the override above again, as it
   * once did, only this check would notice.
   */
  @Test
  void theContextRunsTheInProcessBrokerAndNoRelay() {
    assertThat(applicationContext.getBeansOfType(SimpleBrokerMessageHandler.class))
        .as("Spring's in-process broker should be handling STOMP")
        .hasSize(1);
    assertThat(applicationContext.getBeansOfType(StompBrokerRelayMessageHandler.class))
        .as("no relay to an external broker should exist")
        .isEmpty();
  }

  /**
   * Verifies that a whole live session — broadcasts, per-user acknowledgements and organiser-only
   * analytics — works with no broker service running.
   */
  @Test
  void aFullSessionRunsOverTheInProcessBrokerWithNoRelay() throws Exception {
    Auth organiser = organiser();
    long eventId = createEvent(organiser, "No Broker Event");
    long quizId = createQuiz(organiser, eventId, "No Broker Quiz");
    JsonNode question = createSingleSelectQuestion(organiser, quizId, "Question", 1, 30);
    long questionId = question.path("id").asLong();
    long correct = question.path("options").get(0).path("id").asLong();

    JsonNode session =
        postJson("/api/sessions", organiser, Map.of("quizId", quizId), 201).path("data");
    long sessionId = session.path("id").asLong();

    WebSocketStompClient organiserClient = stompClient();
    WebSocketStompClient participantClient = stompClient();
    StompSession organiserSession = connect(organiserClient, organiser.token());
    StompSession participantSession = connect(participantClient, null);

    BlockingQueue<JsonNode> questionEvents = new LinkedBlockingQueue<>();
    BlockingQueue<JsonNode> analyticsEvents = new LinkedBlockingQueue<>();
    BlockingQueue<JsonNode> answerAcks = new LinkedBlockingQueue<>();

    subscribe(organiserSession, "/topic/session." + sessionId + ".analytics", analyticsEvents);
    subscribe(participantSession, "/topic/session." + sessionId + ".question", questionEvents);
    subscribe(participantSession, "/user/queue/answers", answerAcks);

    String rejoinToken =
        postJson(
                "/api/sessions/join",
                null,
                Map.of("joinCode", session.path("joinCode").asString(), "displayName", "Lin"),
                200)
            .path("data")
            .path("rejoinToken")
            .asString();

    // Topic broadcast — the publisher only reaches this point if the in-process broker announced
    // itself as available on startup.
    assertThat(waitForEvent(questionEvents, "PARTICIPANT_JOINED").path("count").asLong())
        .isEqualTo(1);

    postJson("/api/sessions/" + sessionId + "/start", organiser, Map.of(), 200);
    assertThat(waitForEvent(questionEvents, "QUESTION_DISPLAYED").path("questionId").asLong())
        .isEqualTo(questionId);

    postJson("/api/sessions/" + sessionId + "/start-timer", organiser, Map.of(), 200);
    assertThat(waitForEvent(questionEvents, "TIMER_START").path("timeLimitSeconds").asInt())
        .isEqualTo(30);

    StompHeaders answerHeaders = new StompHeaders();
    answerHeaders.setDestination("/app/session/" + sessionId + "/answer");
    participantSession.send(
        answerHeaders,
        Map.of(
            "rejoinToken",
            rejoinToken,
            "questionId",
            questionId,
            "selectedOptionIds",
            List.of(correct),
            "clientRequestId",
            "simple-1"));

    // Per-user queue — /user/** routing is handled in-process here rather than by the broker.
    assertThat(waitForEvent(answerAcks, "ANSWER_ACCEPTED").path("clientRequestId").asString())
        .isEqualTo("simple-1");
    assertThat(waitForEvent(analyticsEvents, "ANSWER_UPDATE").path("totalAnswered").asLong())
        .isEqualTo(1);

    postJson("/api/sessions/" + sessionId + "/end-timer", organiser, Map.of(), 200);
    assertThat(waitForEvent(questionEvents, "QUESTION_FROZEN").path("questionId").asLong())
        .isEqualTo(questionId);
    assertThat(
            waitForEvent(questionEvents, "PARTICIPANT_LEADERBOARD")
                .path("leaderboard")
                .get(0)
                .path("score")
                .asLong())
        .isEqualTo(10);

    participantSession.disconnect();
    organiserSession.disconnect();
  }

  /** Answers one player sends back to back are saved in order, so the last pick counts. */
  @Test
  void answersSentBackToBackAreSavedInOrder() throws Exception {
    Auth organiser = organiser();
    long quizId = createQuiz(organiser, createEvent(organiser, "Order Event"), "Order Quiz");
    JsonNode question = createSingleSelectQuestion(organiser, quizId, "Question", 1, 120);
    long questionId = question.path("id").asLong();
    long first = question.path("options").get(0).path("id").asLong();
    long second = question.path("options").get(1).path("id").asLong();
    JsonNode session =
        postJson("/api/sessions", organiser, Map.of("quizId", quizId), 201).path("data");
    long sessionId = session.path("id").asLong();
    String rejoinToken =
        postJson(
                "/api/sessions/join",
                null,
                Map.of("joinCode", session.path("joinCode").asString(), "displayName", "Lin"),
                200)
            .path("data")
            .path("rejoinToken")
            .asString();

    StompSession player = connect(stompClient(), null);
    BlockingQueue<JsonNode> acks = new LinkedBlockingQueue<>();
    subscribe(player, "/user/queue/answers", acks);
    postJson("/api/sessions/" + sessionId + "/start", organiser, Map.of(), 200);
    postJson("/api/sessions/" + sessionId + "/start-timer", organiser, Map.of(), 200);

    for (int round = 0; round < 40; round++) {
      long last = round % 2 == 0 ? second : first;
      for (long pick : List.of(last == first ? second : first, last)) {
        player.send(
            "/app/session/" + sessionId + "/answer",
            Map.of(
                "rejoinToken",
                rejoinToken,
                "questionId",
                questionId,
                "selectedOptionIds",
                List.of(pick),
                "clientRequestId",
                round + ":" + pick));
      }
      waitForEvent(acks, "ANSWER_ACCEPTED");
      waitForEvent(acks, "ANSWER_ACCEPTED");

      JsonNode saved =
          postJson(
                  "/api/sessions/rejoin",
                  null,
                  Map.of("sessionId", sessionId, "rejoinToken", rejoinToken),
                  200)
              .path("data")
              .path("currentQuestion")
              .path("selectedOptionIds");
      assertThat(saved.get(0).asLong()).as("round %d", round).isEqualTo(last);
    }
    player.disconnect();
  }

  /**
   * Verifies that a client cannot publish to a session topic on the in-process broker either — the
   * mode the deployed instance runs. Here the broker lives in the same JVM, so a frame a client
   * sends to {@code /topic/**} would be delivered to subscribers directly.
   */
  @Test
  void clientsCannotPublishToSessionTopicsWithoutARelay() throws Exception {
    Auth organiser = organiser();
    long eventId = createEvent(organiser, "No Broker Forgery Event");
    long quizId = createQuiz(organiser, eventId, "No Broker Forgery Quiz");
    createSingleSelectQuestion(organiser, quizId, "Question", 1, 30);
    JsonNode session =
        postJson("/api/sessions", organiser, Map.of("quizId", quizId), 201).path("data");
    long sessionId = session.path("id").asLong();
    String questionTopic = "/topic/session." + sessionId + ".question";

    WebSocketStompClient playerClient = stompClient();
    StompSession player = connect(playerClient, null);
    BlockingQueue<JsonNode> playerEvents = new LinkedBlockingQueue<>();
    subscribe(player, questionTopic, playerEvents);

    CountDownLatch forgerRejected = new CountDownLatch(1);
    WebSocketStompClient forgerClient = stompClient();
    StompSession forger = connect(forgerClient, null, forgerRejected);
    StompHeaders forged = new StompHeaders();
    forged.setDestination(questionTopic);
    forger.send(forged, Map.of("event", "SESSION_END"));

    assertThat(forgerRejected.await(10, TimeUnit.SECONDS))
        .as("a client SEND to a topic must be refused")
        .isTrue();

    postJson(
        "/api/sessions/join",
        null,
        Map.of("joinCode", session.path("joinCode").asString(), "displayName", "Lin"),
        200);
    JsonNode first = playerEvents.poll(10, TimeUnit.SECONDS);
    assertThat(first).as("the genuine event stream keeps flowing").isNotNull();
    assertThat(first.path("event").asString()).isEqualTo("PARTICIPANT_JOINED");

    player.disconnect();
  }

  /**
   * Verifies that organiser-only topics stay protected without a relay — subscription authorisation
   * runs in the channel interceptor, so it must not silently become permissive.
   */
  @Test
  void organiserTopicsRemainProtectedWithoutARelay() throws Exception {
    Auth owner = organiser();
    Auth intruder = organiser();
    long eventId = createEvent(owner, "No Broker Private Event");
    long quizId = createQuiz(owner, eventId, "No Broker Private Quiz");
    createSingleSelectQuestion(owner, quizId, "Question", 1, 30);

    long sessionId =
        postJson("/api/sessions", owner, Map.of("quizId", quizId), 201)
            .path("data")
            .path("id")
            .asLong();

    WebSocketStompClient client = stompClient();
    CountDownLatch rejected = new CountDownLatch(1);
    StompSession session = connect(client, intruder.token(), rejected);
    session.subscribe(
        "/topic/session." + sessionId + ".analytics", handler(new LinkedBlockingQueue<>()));

    assertThat(rejected.await(10, TimeUnit.SECONDS))
        .as("a non-owner must not reach organiser analytics, broker or no broker")
        .isTrue();
  }
}
