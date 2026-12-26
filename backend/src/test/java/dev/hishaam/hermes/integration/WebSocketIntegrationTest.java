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
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.messaging.WebSocketStompClient;
import tools.jackson.databind.JsonNode;

class WebSocketIntegrationTest extends BaseIntegrationTest {

  @Autowired private ApplicationContext applicationContext;

  /**
   * Every other test here passes on either broker, so only this would notice the relay pin no
   * longer applying.
   */
  @Test
  void theContextRunsTheRelayAndNoInProcessBroker() {
    assertThat(applicationContext.getBeansOfType(StompBrokerRelayMessageHandler.class))
        .as("the relay to RabbitMQ should be handling STOMP")
        .hasSize(1);
    assertThat(applicationContext.getBeansOfType(SimpleBrokerMessageHandler.class))
        .as("Spring's in-process broker should not be running")
        .isEmpty();
  }

  @Test
  void stompFlowPublishesSessionEventsAndPerUserAnswerAcknowledgements() throws Exception {
    Auth organiser = organiser();
    long eventId = createEvent(organiser, "Socket Event");
    long quizId = createQuiz(organiser, eventId, "Socket Quiz");
    JsonNode question = createSingleSelectQuestion(organiser, quizId, "Socket question", 1, 30);
    long questionId = question.path("id").asLong();
    long optionId = question.path("options").get(0).path("id").asLong();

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

    JsonNode join =
        postJson(
                "/api/sessions/join",
                null,
                Map.of("joinCode", session.path("joinCode").asString(), "displayName", "Lin"),
                200)
            .path("data");
    String rejoinToken = join.path("rejoinToken").asString();
    assertThat(waitForEvent(questionEvents, "PARTICIPANT_JOINED").path("count").asLong())
        .isEqualTo(1);

    postJson("/api/sessions/" + sessionId + "/start", organiser, Map.of(), 200);
    JsonNode displayed = waitForEvent(questionEvents, "QUESTION_DISPLAYED");
    assertThat(displayed.path("questionId").asLong()).isEqualTo(questionId);
    assertThat(displayed.path("options")).hasSize(2);

    postJson("/api/sessions/" + sessionId + "/start-timer", organiser, Map.of(), 200);
    JsonNode timerStart = waitForEvent(questionEvents, "TIMER_START");
    assertThat(timerStart.path("questionId").asLong()).isEqualTo(questionId);
    assertThat(timerStart.path("timeLimitSeconds").asInt()).isEqualTo(30);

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
            List.of(optionId),
            "clientRequestId",
            "ws-answer-1"));

    JsonNode accepted = waitForEvent(answerAcks, "ANSWER_ACCEPTED");
    assertThat(accepted.path("clientRequestId").asString()).isEqualTo("ws-answer-1");
    assertThat(accepted.path("questionId").asLong()).isEqualTo(questionId);
    assertThat(accepted.path("lockedIn").asBoolean()).isFalse();

    JsonNode answerUpdate = waitForEvent(analyticsEvents, "ANSWER_UPDATE");
    assertThat(answerUpdate.path("questionId").asLong()).isEqualTo(questionId);
    assertThat(answerUpdate.path("totalAnswered").asLong()).isEqualTo(1);
    assertThat(answerUpdate.path("totalParticipants").asLong()).isEqualTo(1);

    StompHeaders lockHeaders = new StompHeaders();
    lockHeaders.setDestination("/app/session/" + sessionId + "/lock-in");
    participantSession.send(
        lockHeaders,
        Map.of(
            "rejoinToken", rejoinToken, "questionId", questionId, "clientRequestId", "ws-lock-1"));

    JsonNode lockAccepted = waitForEvent(answerAcks, "ANSWER_ACCEPTED");
    assertThat(lockAccepted.path("clientRequestId").asString()).isEqualTo("ws-lock-1");
    assertThat(lockAccepted.path("lockedIn").asBoolean()).isTrue();

    postJson("/api/sessions/" + sessionId + "/end-timer", organiser, Map.of(), 200);
    assertThat(waitForEvent(questionEvents, "QUESTION_FROZEN").path("questionId").asLong())
        .isEqualTo(questionId);
    assertThat(waitForEvent(questionEvents, "QUESTION_REVIEWED").path("questionId").asLong())
        .isEqualTo(questionId);
    JsonNode leaderboard = waitForEvent(questionEvents, "PARTICIPANT_LEADERBOARD");
    assertThat(leaderboard.path("leaderboard").get(0).path("displayName").asString())
        .isEqualTo("Lin");
    assertThat(leaderboard.path("leaderboard").get(0).path("score").asLong()).isEqualTo(10);

    // disconnect() races with the relay's teardown and logs "Failed to forward DISCONNECT".
    // Harmless; silencing the logger would mask real connection regressions.
    participantSession.disconnect();
    organiserSession.disconnect();
  }

  @Test
  void answerAndLockInFailuresReachTheSubmittingParticipantAsRejectionFrames() throws Exception {
    Auth organiser = organiser();
    long eventId = createEvent(organiser, "Rejection Event");
    long quizId = createQuiz(organiser, eventId, "Rejection Quiz");
    JsonNode first = createSingleSelectQuestion(organiser, quizId, "First question", 1, 30);
    JsonNode second = createSingleSelectQuestion(organiser, quizId, "Second question", 2, 30);
    long firstQuestionId = first.path("id").asLong();
    long secondQuestionId = second.path("id").asLong();
    long firstOptionId = first.path("options").get(0).path("id").asLong();
    long secondOptionId = second.path("options").get(0).path("id").asLong();

    JsonNode session =
        postJson("/api/sessions", organiser, Map.of("quizId", quizId), 201).path("data");
    long sessionId = session.path("id").asLong();

    WebSocketStompClient participantClient = stompClient();
    StompSession participantSession = connect(participantClient, null);
    BlockingQueue<JsonNode> answerAcks = new LinkedBlockingQueue<>();
    BlockingQueue<JsonNode> questionEvents = new LinkedBlockingQueue<>();
    subscribe(participantSession, "/user/queue/answers", answerAcks);
    subscribe(participantSession, "/topic/session." + sessionId + ".question", questionEvents);

    String rejoinToken =
        postJson(
                "/api/sessions/join",
                null,
                Map.of("joinCode", session.path("joinCode").asString(), "displayName", "Rey"),
                200)
            .path("data")
            .path("rejoinToken")
            .asString();

    postJson("/api/sessions/" + sessionId + "/start", organiser, Map.of(), 200);
    waitForEvent(questionEvents, "QUESTION_DISPLAYED");

    sendAnswer(participantSession, sessionId, rejoinToken, firstQuestionId, firstOptionId, "rej-1");
    JsonNode tooEarly = waitForEvent(answerAcks, "ANSWER_REJECTED");
    assertThat(tooEarly.path("clientRequestId").asString()).isEqualTo("rej-1");
    assertThat(tooEarly.path("questionId").asLong()).isEqualTo(firstQuestionId);
    assertThat(tooEarly.path("code").asString()).isEqualTo("CONFLICT");
    assertThat(tooEarly.path("message").asString())
        .isEqualTo("Question is not currently accepting answers");
    assertThat(tooEarly.path("lockedIn").asBoolean()).isFalse();

    postJson("/api/sessions/" + sessionId + "/start-timer", organiser, Map.of(), 200);
    waitForEvent(questionEvents, "TIMER_START");

    StompHeaders lockHeaders = new StompHeaders();
    lockHeaders.setDestination("/app/session/" + sessionId + "/lock-in");
    participantSession.send(
        lockHeaders,
        Map.of(
            "rejoinToken", rejoinToken, "questionId", firstQuestionId, "clientRequestId", "rej-2"));

    JsonNode lockTooEarly = waitForEvent(answerAcks, "ANSWER_REJECTED");
    assertThat(lockTooEarly.path("clientRequestId").asString()).isEqualTo("rej-2");
    assertThat(lockTooEarly.path("code").asString()).isEqualTo("CONFLICT");
    assertThat(lockTooEarly.path("message").asString())
        .isEqualTo("Cannot lock in before submitting an answer");
    assertThat(lockTooEarly.path("lockedIn").asBoolean()).isTrue();

    sendAnswer(
        participantSession, sessionId, rejoinToken, secondQuestionId, secondOptionId, "rej-3");
    JsonNode staleQuestion = waitForEvent(answerAcks, "ANSWER_REJECTED");
    assertThat(staleQuestion.path("clientRequestId").asString()).isEqualTo("rej-3");
    assertThat(staleQuestion.path("questionId").asLong()).isEqualTo(secondQuestionId);
    assertThat(staleQuestion.path("message").asString()).isEqualTo("Question is no longer active");

    sendAnswer(participantSession, sessionId, rejoinToken, firstQuestionId, firstOptionId, "rej-4");
    assertThat(waitForEvent(answerAcks, "ANSWER_ACCEPTED").path("clientRequestId").asString())
        .isEqualTo("rej-4");

    participantSession.disconnect();
  }

  @Test
  void clientsCannotPublishToSessionTopics() throws Exception {
    Auth organiser = organiser();
    long eventId = createEvent(organiser, "Forgery Event");
    long quizId = createQuiz(organiser, eventId, "Forgery Quiz");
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

  private StompSession connectWithRawAuthHeader(WebSocketStompClient client, String authHeader)
      throws Exception {
    StompHeaders headers = new StompHeaders();
    headers.add("Authorization", authHeader);
    StompSession session =
        client
            .connectAsync(
                wsUrl(), new WebSocketHttpHeaders(), headers, new StompSessionHandlerAdapter() {})
            .get(10, TimeUnit.SECONDS);
    session.setAutoReceipt(true);
    return session;
  }

  private void sendAnswer(
      StompSession session,
      long sessionId,
      String rejoinToken,
      long questionId,
      long optionId,
      String clientRequestId) {
    StompHeaders headers = new StompHeaders();
    headers.setDestination("/app/session/" + sessionId + "/answer");
    session.send(
        headers,
        Map.of(
            "rejoinToken",
            rejoinToken,
            "questionId",
            questionId,
            "selectedOptionIds",
            List.of(optionId),
            "clientRequestId",
            clientRequestId));
  }

  @Test
  void unusableCredentialsFallBackToAnAnonymousConnectionInsteadOfFailing() throws Exception {
    Auth owner = organiser();
    long eventId = createEvent(owner, "Degraded Auth Event");
    long quizId = createQuiz(owner, eventId, "Degraded Auth Quiz");
    JsonNode question = createSingleSelectQuestion(owner, quizId, "Question", 1, 30);
    long questionId = question.path("id").asLong();

    JsonNode session = postJson("/api/sessions", owner, Map.of("quizId", quizId), 201).path("data");
    long sessionId = session.path("id").asLong();

    WebSocketStompClient client = stompClient();
    StompSession degraded = connect(client, "not-a-real-jwt");
    BlockingQueue<JsonNode> questionEvents = new LinkedBlockingQueue<>();
    subscribe(degraded, "/topic/session." + sessionId + ".question", questionEvents);

    postJson(
        "/api/sessions/join",
        null,
        Map.of("joinCode", session.path("joinCode").asString(), "displayName", "Stale"),
        200);
    postJson("/api/sessions/" + sessionId + "/start", owner, Map.of(), 200);
    assertThat(waitForEvent(questionEvents, "QUESTION_DISPLAYED").path("questionId").asLong())
        .as("an unauthenticated client still receives the participant question stream")
        .isEqualTo(questionId);

    WebSocketStompClient basicAuthClient = stompClient();
    StompSession basicAuth = connectWithRawAuthHeader(basicAuthClient, "Basic dXNlcjpwYXNz");
    BlockingQueue<JsonNode> basicAuthEvents = new LinkedBlockingQueue<>();
    subscribe(basicAuth, "/topic/session." + sessionId + ".question", basicAuthEvents);
    postJson("/api/sessions/" + sessionId + "/start-timer", owner, Map.of(), 200);
    assertThat(waitForEvent(basicAuthEvents, "TIMER_START").path("questionId").asLong())
        .isEqualTo(questionId);
    basicAuth.disconnect();

    CountDownLatch rejected = new CountDownLatch(1);
    WebSocketStompClient probeClient = stompClient();
    StompSession probe = connect(probeClient, "not-a-real-jwt", rejected);
    probe.subscribe(
        "/topic/session." + sessionId + ".analytics", handler(new LinkedBlockingQueue<>()));
    assertThat(rejected.await(10, TimeUnit.SECONDS))
        .as("a degraded connection must not gain organiser access")
        .isTrue();

    degraded.disconnect();
  }

  @Test
  void organiserTopicsForUnknownSessionsAreRejected() throws Exception {
    Auth owner = organiser();

    WebSocketStompClient client = stompClient();
    CountDownLatch rejected = new CountDownLatch(1);
    StompSession session = connect(client, owner.token(), rejected);
    session.subscribe("/topic/session.999999.analytics", handler(new LinkedBlockingQueue<>()));

    assertThat(rejected.await(10, TimeUnit.SECONDS))
        .as("a valid organiser may not subscribe to a session that does not exist")
        .isTrue();
  }

  @Test
  void organiserTopicsRejectSubscriptionsFromNonOwnersAndAnonymousClients() throws Exception {
    Auth owner = organiser();
    Auth intruder = organiser();
    long eventId = createEvent(owner, "Private Socket Event");
    long quizId = createQuiz(owner, eventId, "Private Socket Quiz");
    createSingleSelectQuestion(owner, quizId, "Question", 1, 30);

    JsonNode session = postJson("/api/sessions", owner, Map.of("quizId", quizId), 201).path("data");
    long sessionId = session.path("id").asLong();

    WebSocketStompClient intruderClient = stompClient();
    CountDownLatch intruderRejected = new CountDownLatch(1);
    StompSession intruderSession = connect(intruderClient, intruder.token(), intruderRejected);
    // A denied subscription closes the WebSocket, so a disconnect() here would throw.
    intruderSession.subscribe(
        "/topic/session." + sessionId + ".analytics", handler(new LinkedBlockingQueue<>()));
    assertThat(intruderRejected.await(10, TimeUnit.SECONDS))
        .as("authenticated non-owner subscription to the analytics topic must be rejected")
        .isTrue();

    WebSocketStompClient anonymousClient = stompClient();
    CountDownLatch anonymousRejected = new CountDownLatch(1);
    StompSession anonymousSession = connect(anonymousClient, null, anonymousRejected);
    anonymousSession.subscribe(
        "/topic/session." + sessionId + ".analytics", handler(new LinkedBlockingQueue<>()));
    assertThat(anonymousRejected.await(10, TimeUnit.SECONDS))
        .as("anonymous subscription to the analytics topic must be rejected")
        .isTrue();
  }
}
