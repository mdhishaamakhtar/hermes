package dev.hishaam.hermes.unit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import dev.hishaam.hermes.dto.session.AnswerStats;
import dev.hishaam.hermes.dto.session.QuizSnapshot;
import dev.hishaam.hermes.dto.session.SessionResultsResponse;
import dev.hishaam.hermes.dto.ws.WsPayloads;
import dev.hishaam.hermes.entity.enums.DisplayMode;
import dev.hishaam.hermes.entity.enums.QuestionType;
import dev.hishaam.hermes.repository.redis.SessionScoringRedisRepository;
import dev.hishaam.hermes.repository.redis.SessionStateRedisRepository;
import dev.hishaam.hermes.service.LeaderboardService;
import dev.hishaam.hermes.service.session.SessionEventPublisher;
import dev.hishaam.hermes.util.WsTopics;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.broker.BrokerAvailabilityEvent;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

/** The integration tests only ever see a healthy broker. */
@ExtendWith(MockitoExtension.class)
class SessionEventPublisherTest {

  private static final Long SESSION_ID = 1L;
  private static final Long QUESTION_ID = 2L;

  @Mock private SimpMessagingTemplate messaging;
  @Mock private SessionStateRedisRepository stateStore;
  @Mock private SessionScoringRedisRepository scoringStore;
  @Mock private LeaderboardService leaderboardService;

  @InjectMocks private SessionEventPublisher publisher;

  private final TransactionTemplate transaction =
      new TransactionTemplate(new NoResourceTransactionManager());

  private void brokerOnline() {
    publisher.onBrokerAvailability(new BrokerAvailabilityEvent(true, this));
  }

  private void brokerOffline() {
    publisher.onBrokerAvailability(new BrokerAvailabilityEvent(false, this));
  }

  @BeforeEach
  void assumeBrokerUp() {
    brokerOnline();
  }

  @Test
  void nothingIsSentBeforeTheBrokerReportsItselfOnline() {
    brokerOffline();

    publisher.publishParticipantJoined(SESSION_ID, 3, 9L, "Ada");
    publisher.publishSessionEnd(SESSION_ID);
    publisher.publishAnswerAccepted("ws:1", "req-1", QUESTION_ID, false);

    verifyNoInteractions(messaging);
  }

  @Test
  void broadcastsAreDroppedQuietlyAfterTheBrokerGoesOffline() {
    publisher.publishParticipantJoined(SESSION_ID, 1, 9L, "Ada");
    verify(messaging, never()).convertAndSendToUser(anyString(), anyString(), any());

    brokerOffline();
    publisher.publishParticipantJoined(SESSION_ID, 2, 9L, "Ada");
    publisher.publishAnswerRejected("ws:1", "req-1", QUESTION_ID, "CONFLICT", "nope", false);

    verify(messaging, times(1)).convertAndSend(anyString(), (Object) any());
  }

  @Test
  void deliveryFailuresAreSwallowedRatherThanPropagated() {
    doThrow(new MessageDeliveryException("relay refused"))
        .when(messaging)
        .convertAndSend(anyString(), (Object) any());
    doThrow(new MessageDeliveryException("relay refused"))
        .when(messaging)
        .convertAndSendToUser(anyString(), anyString(), any());

    publisher.publishParticipantJoined(SESSION_ID, 1, 9L, "Ada");
    publisher.publishAnswerAccepted("ws:1", "req-1", QUESTION_ID, false);
  }

  @Test
  void acknowledgementsReachTheNamedUser() {
    publisher.publishAnswerAccepted("ws:1", "req-1", QUESTION_ID, false);
    publisher.publishAnswerRejected("ws:1", "req-2", QUESTION_ID, "CONFLICT", "nope", true);

    ArgumentCaptor<Object> payloads = ArgumentCaptor.forClass(Object.class);
    verify(messaging, times(2))
        .convertAndSendToUser(eq("ws:1"), eq("/queue/answers"), payloads.capture());

    assertThat(payloads.getAllValues())
        .satisfiesExactly(
            accepted -> {
              assertThat(accepted).isInstanceOf(WsPayloads.AnswerAccepted.class);
              assertThat(((WsPayloads.AnswerAccepted) accepted).clientRequestId())
                  .isEqualTo("req-1");
              assertThat(((WsPayloads.AnswerAccepted) accepted).lockedIn()).isFalse();
            },
            rejected -> {
              assertThat(rejected).isInstanceOf(WsPayloads.AnswerRejected.class);
              assertThat(((WsPayloads.AnswerRejected) rejected).code()).isEqualTo("CONFLICT");
              assertThat(((WsPayloads.AnswerRejected) rejected).lockedIn()).isTrue();
            });
  }

  @Test
  void sessionEndWaitsForTheCommitAndCarriesTheFinalStandings() {
    List<SessionResultsResponse.LeaderboardEntry> standings =
        List.of(new SessionResultsResponse.LeaderboardEntry(1, 7L, "Lin", 10));
    when(leaderboardService.standings(SESSION_ID)).thenReturn(standings);

    transaction.executeWithoutResult(status -> {
      publisher.publishSessionEnd(SESSION_ID);
      verifyNoInteractions(messaging);
    });

    verify(messaging)
        .convertAndSend(
            eq(WsTopics.sessionQuestion(SESSION_ID)), (Object) any(WsPayloads.SessionEnd.class));
    ArgumentCaptor<WsPayloads.SessionEndAnalytics> analytics =
        ArgumentCaptor.forClass(WsPayloads.SessionEndAnalytics.class);
    verify(messaging)
        .convertAndSend(eq(WsTopics.sessionAnalytics(SESSION_ID)), (Object) analytics.capture());
    assertThat(analytics.getValue().leaderboard()).isEqualTo(standings);
    assertThat(analytics.getValue().totalParticipants()).isEqualTo(1);
  }

  @Test
  void theOrganiserGetsEveryCountWhilePlayersFollowTheDisplayMode() {
    QuizSnapshot.QuestionSnapshot question =
        new QuizSnapshot.QuestionSnapshot(
            QUESTION_ID,
            "Hidden",
            QuestionType.SINGLE_SELECT,
            1,
            30,
            null,
            DisplayMode.CODE_DISPLAY,
            List.of(new QuizSnapshot.OptionSnapshot(7L, "A", 10, 0)),
            null,
            false);

    publisher.publishAnswerUpdate(SESSION_ID, question, new AnswerStats(Map.of(7L, 3L), 3, 5, 1));

    ArgumentCaptor<WsPayloads.AnswerUpdate> organiser =
        ArgumentCaptor.forClass(WsPayloads.AnswerUpdate.class);
    verify(messaging)
        .convertAndSend(eq(WsTopics.sessionAnalytics(SESSION_ID)), (Object) organiser.capture());
    assertThat(organiser.getValue().counts()).containsEntry(7L, 3L);
    assertThat(organiser.getValue().totalAnswered()).isEqualTo(3);
    verify(messaging, never())
        .convertAndSend(eq(WsTopics.sessionQuestion(SESSION_ID)), any(Object.class));
  }

  @Test
  void sessionEndIsDroppedWhenTheTransactionRollsBack() {
    transaction.executeWithoutResult(status -> {
      publisher.publishSessionEnd(SESSION_ID);
      status.setRollbackOnly();
    });

    verifyNoInteractions(messaging);
  }

  @Test
  void sessionEndIsSentAtOnceOutsideATransaction() {
    publisher.publishSessionEnd(SESSION_ID);

    verify(messaging, times(2)).convertAndSend(anyString(), (Object) any());
  }

  /** Runs Spring's real transaction synchronization callbacks with no resource behind them. */
  private static final class NoResourceTransactionManager
      extends AbstractPlatformTransactionManager {

    @Override
    protected Object doGetTransaction() {
      return new Object();
    }

    @Override
    protected void doBegin(Object transaction, TransactionDefinition definition) {}

    @Override
    protected void doCommit(DefaultTransactionStatus status) {}

    @Override
    protected void doRollback(DefaultTransactionStatus status) {}
  }
}
