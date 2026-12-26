package dev.hishaam.hermes.unit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import dev.hishaam.hermes.dto.session.CreateSessionRequest;
import dev.hishaam.hermes.dto.session.QuizSnapshot;
import dev.hishaam.hermes.dto.session.SessionResponse;
import dev.hishaam.hermes.entity.Question;
import dev.hishaam.hermes.entity.Quiz;
import dev.hishaam.hermes.entity.QuizSession;
import dev.hishaam.hermes.exception.AppException;
import dev.hishaam.hermes.repository.ParticipantAnswerRepository;
import dev.hishaam.hermes.repository.ParticipantRepository;
import dev.hishaam.hermes.repository.QuizRepository;
import dev.hishaam.hermes.repository.QuizSessionRepository;
import dev.hishaam.hermes.repository.redis.SessionScoringRedisRepository;
import dev.hishaam.hermes.repository.redis.SessionStateRedisRepository;
import dev.hishaam.hermes.service.LeaderboardService;
import dev.hishaam.hermes.service.OwnershipService;
import dev.hishaam.hermes.service.session.SessionEngine;
import dev.hishaam.hermes.service.session.SessionService;
import dev.hishaam.hermes.service.session.SessionSnapshotService;
import dev.hishaam.hermes.service.session.SessionTimerScheduler;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/** Join-code collisions and Redis outages can't be provoked against a live stack. */
@ExtendWith(MockitoExtension.class)
class SessionServiceTest {

  private static final Long SESSION_ID = 42L;
  private static final Long QUIZ_ID = 9L;
  private static final Long USER_ID = 7L;

  @Mock private QuizSessionRepository sessionRepository;
  @Mock private QuizRepository quizRepository;
  @Mock private ParticipantAnswerRepository participantAnswerRepository;
  @Mock private ParticipantRepository participantRepository;
  @Mock private OwnershipService ownershipService;
  @Mock private SessionSnapshotService snapshotService;
  @Mock private SessionStateRedisRepository stateStore;
  @Mock private SessionScoringRedisRepository scoringStore;
  @Mock private SessionEngine engine;
  @Mock private SessionTimerScheduler timerScheduler;
  @Mock private LeaderboardService leaderboardService;

  @InjectMocks private SessionService sessionService;

  @Nested
  class JoinCodeGeneration {

    private void quizWithOneQuestion() {
      Quiz quiz =
          Quiz.builder()
              .id(QUIZ_ID)
              .title("Quiz")
              .questions(List.of(Question.builder().id(1L).text("Q").build()))
              .build();
      when(quizRepository.findByIdWithQuestions(QUIZ_ID)).thenReturn(Optional.of(quiz));
      when(snapshotService.buildSnapshot(quiz))
          .thenReturn(new QuizSnapshot(QUIZ_ID, "Quiz", List.of(), List.of(), false));
      when(snapshotService.serialize(any())).thenReturn("{}");
      when(sessionRepository.save(any()))
          .thenAnswer(invocation -> invocation.<QuizSession>getArgument(0));
    }

    @Test
    void collidingJoinCodesAreRetriedUntilOneIsReserved() {
      quizWithOneQuestion();
      when(stateStore.tryReserveJoinCode(anyString()))
          .thenReturn(false)
          .thenReturn(false)
          .thenReturn(true);

      SessionResponse response =
          sessionService.createSession(new CreateSessionRequest(QUIZ_ID), USER_ID);

      assertThat(response.joinCode()).hasSize(6);
      verify(stateStore, times(3)).tryReserveJoinCode(anyString());
      verify(sessionRepository).save(any());
    }

    @Test
    void exhaustingEveryAttemptFailsInsteadOfIssuingADuplicateCode() {
      Quiz quiz =
          Quiz.builder()
              .id(QUIZ_ID)
              .title("Quiz")
              .questions(List.of(Question.builder().id(1L).text("Q").build()))
              .build();
      when(quizRepository.findByIdWithQuestions(QUIZ_ID)).thenReturn(Optional.of(quiz));
      when(snapshotService.buildSnapshot(quiz))
          .thenReturn(new QuizSnapshot(QUIZ_ID, "Quiz", List.of(), List.of(), false));
      when(snapshotService.serialize(any())).thenReturn("{}");
      when(stateStore.tryReserveJoinCode(anyString())).thenReturn(false);

      assertThatThrownBy(
              () -> sessionService.createSession(new CreateSessionRequest(QUIZ_ID), USER_ID))
          .isInstanceOf(AppException.class)
          .hasMessage("Failed to generate unique join code");

      verify(stateStore, times(10)).tryReserveJoinCode(anyString());
      verify(sessionRepository, never()).save(any());
    }

    @Test
    void sessionsAreRefusedForQuizzesWithoutQuestions() {
      when(quizRepository.findByIdWithQuestions(QUIZ_ID))
          .thenReturn(Optional.of(Quiz.builder().id(QUIZ_ID).title("Empty").build()));

      assertThatThrownBy(
              () -> sessionService.createSession(new CreateSessionRequest(QUIZ_ID), USER_ID))
          .isInstanceOf(AppException.class)
          .hasMessage("Quiz must have at least one question");

      verify(stateStore, never()).tryReserveJoinCode(anyString());
    }
  }

  @Nested
  class Abandon {

    @Test
    void abandonDeletesPersistedRowsEvenWhenRedisCleanupFails() {
      when(snapshotService.loadSnapshot(SESSION_ID))
          .thenThrow(new IllegalStateException("snapshot key evicted"));

      assertThatCode(() -> sessionService.abandonSession(SESSION_ID, USER_ID))
          .doesNotThrowAnyException();

      verify(ownershipService).requireSessionOwner(SESSION_ID, USER_ID);
      verify(timerScheduler).cancelQuestionTimer(SESSION_ID);
      verify(stateStore).clearTimer(SESSION_ID);
      verify(participantAnswerRepository).deleteBySessionIdIn(List.of(SESSION_ID));
      verify(participantRepository).deleteBySessionIdIn(List.of(SESSION_ID));
      verify(sessionRepository).deleteById(SESSION_ID);
    }

    @Test
    void abandonCleansRedisStateAndScoringKeysWhenTheSnapshotLoads() {
      QuizSnapshot snapshot = new QuizSnapshot(QUIZ_ID, "Quiz", List.of(), List.of(), false);
      when(snapshotService.loadSnapshot(SESSION_ID)).thenReturn(snapshot);

      sessionService.abandonSession(SESSION_ID, USER_ID);

      verify(stateStore).cleanupSessionKeys(SESSION_ID, null);
      verify(scoringStore).cleanupScoringKeys(SESSION_ID, snapshot);
      verify(sessionRepository).deleteById(SESSION_ID);
    }

    @Test
    void abandonDeletesNothingWhenOwnershipCheckFails() {
      when(ownershipService.requireSessionOwner(SESSION_ID, USER_ID))
          .thenThrow(new IllegalStateException("not the owner"));

      assertThatCode(() -> sessionService.abandonSession(SESSION_ID, USER_ID))
          .isInstanceOf(IllegalStateException.class);

      verify(sessionRepository, never()).deleteById(any());
      verify(participantRepository, never()).deleteBySessionIdIn(any());
    }
  }
}
