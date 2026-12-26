package dev.hishaam.hermes.service.session;

import dev.hishaam.hermes.dto.session.*;
import dev.hishaam.hermes.entity.Quiz;
import dev.hishaam.hermes.entity.QuizSession;
import dev.hishaam.hermes.entity.enums.QuestionLifecycleState;
import dev.hishaam.hermes.entity.enums.SessionStatus;
import dev.hishaam.hermes.entity.enums.StageScene;
import dev.hishaam.hermes.exception.AppException;
import dev.hishaam.hermes.repository.ParticipantAnswerRepository;
import dev.hishaam.hermes.repository.ParticipantRepository;
import dev.hishaam.hermes.repository.QuizRepository;
import dev.hishaam.hermes.repository.QuizSessionRepository;
import dev.hishaam.hermes.repository.redis.SessionScoringRedisRepository;
import dev.hishaam.hermes.repository.redis.SessionStateRedisRepository;
import dev.hishaam.hermes.service.LeaderboardService;
import dev.hishaam.hermes.service.OwnershipService;
import dev.hishaam.hermes.service.ParticipantService;
import java.security.SecureRandom;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Each transition runs under the session's {@link SessionTransitions} lock, so the precondition it
 * checks still holds when it acts.
 */
@Service
public class SessionService {

  private static final Logger log = LoggerFactory.getLogger(SessionService.class);

  private static final SecureRandom SECURE_RANDOM = new SecureRandom();

  /**
   * Read off a projector and typed on a phone, so every character that can pass for another is left
   * out: 0 and O, 1, I and L, and U (read as V).
   */
  private static final String JOIN_CODE_CHARS = "23456789ABCDEFGHJKMNPQRSTVWXYZ";

  private final QuizSessionRepository sessionRepository;
  private final QuizRepository quizRepository;
  private final ParticipantAnswerRepository participantAnswerRepository;
  private final ParticipantRepository participantRepository;
  private final OwnershipService ownershipService;
  private final SessionSnapshotService snapshotService;
  private final SessionStateRedisRepository stateStore;
  private final SessionScoringRedisRepository scoringStore;
  private final SessionEngine engine;
  private final SessionTimerScheduler timerScheduler;
  private final LeaderboardService leaderboardService;
  private final SessionTransitions transitions;
  private final SessionEventPublisher eventPublisher;
  private final ParticipantService participantService;

  public SessionService(
      QuizSessionRepository sessionRepository,
      QuizRepository quizRepository,
      ParticipantAnswerRepository participantAnswerRepository,
      ParticipantRepository participantRepository,
      OwnershipService ownershipService,
      SessionSnapshotService snapshotService,
      SessionStateRedisRepository stateStore,
      SessionScoringRedisRepository scoringStore,
      SessionEngine engine,
      SessionTimerScheduler timerScheduler,
      LeaderboardService leaderboardService,
      SessionTransitions transitions,
      SessionEventPublisher eventPublisher,
      ParticipantService participantService) {
    this.sessionRepository = sessionRepository;
    this.quizRepository = quizRepository;
    this.participantAnswerRepository = participantAnswerRepository;
    this.participantRepository = participantRepository;
    this.ownershipService = ownershipService;
    this.snapshotService = snapshotService;
    this.stateStore = stateStore;
    this.scoringStore = scoringStore;
    this.engine = engine;
    this.timerScheduler = timerScheduler;
    this.leaderboardService = leaderboardService;
    this.transitions = transitions;
    this.eventPublisher = eventPublisher;
    this.participantService = participantService;
  }

  @Transactional
  public SessionResponse createSession(CreateSessionRequest request, Long userId) {
    ownershipService.requireQuizOwner(request.quizId(), userId);

    Quiz quiz =
        quizRepository
            .findByIdWithQuestions(request.quizId())
            .orElseThrow(() -> AppException.notFound("Quiz not found"));
    if (quiz.getQuestions().isEmpty()) {
      throw AppException.badRequest("Quiz must have at least one question");
    }

    QuizSnapshot snapshot = snapshotService.buildSnapshot(quiz);
    String snapshotJson = snapshotService.serialize(snapshot);

    String joinCode = generateJoinCode();

    QuizSession session =
        QuizSession.builder()
            .quiz(quiz)
            .joinCode(joinCode)
            .status(SessionStatus.LOBBY)
            .snapshot(snapshotJson)
            .build();
    session = sessionRepository.save(session);

    stateStore.initSessionKeys(session.getId(), joinCode, snapshotJson);

    return toResponse(session);
  }

  public void startSession(Long sessionId, Long userId) {
    ownershipService.requireSessionOwner(sessionId, userId);
    transitions.run(sessionId, () -> engine.startSessionInternal(sessionId));
  }

  public void startTimer(Long sessionId, Long userId) {
    ownershipService.requireSessionOwner(sessionId, userId);
    transitions.run(sessionId, () -> engine.startTimerInternal(sessionId));
  }

  public void endTimerEarly(Long sessionId, Long userId) {
    ownershipService.requireSessionOwner(sessionId, userId);
    transitions.run(
        sessionId,
        () -> {
          if (stateStore.getQuestionState(sessionId) != QuestionLifecycleState.TIMED) {
            throw AppException.conflict("Timer can only be ended while question is in TIMED state");
          }

          timerScheduler.cancelQuestionTimer(sessionId);
          stateStore.clearTimer(sessionId);
          engine.onTimerExpired(sessionId);
        });
  }

  public void advanceSession(Long sessionId, Long userId) {
    ownershipService.requireSessionOwner(sessionId, userId);
    transitions.run(
        sessionId,
        () -> {
          if (stateStore.getQuestionState(sessionId) != QuestionLifecycleState.REVIEWING) {
            throw AppException.conflict(
                "Cannot advance: current question is not in REVIEWING state");
          }
          stateStore.incrementQuestionSequence(sessionId);
          engine.advanceSessionInternal(sessionId);
        });
  }

  public void endSessionByOrganiser(Long sessionId, Long userId) {
    ownershipService.requireSessionOwner(sessionId, userId);
    transitions.run(
        sessionId,
        () -> {
          timerScheduler.cancelQuestionTimer(sessionId);
          stateStore.clearTimer(sessionId);
          stateStore.incrementQuestionSequence(sessionId);
          engine.doEndSession(sessionId);
        });
  }

  /** Redis cleanup is best effort: a failure there must not keep the rows alive. */
  @Transactional
  public void abandonSession(Long sessionId, Long userId) {
    ownershipService.requireSessionOwner(sessionId, userId);
    timerScheduler.cancelQuestionTimer(sessionId);
    stateStore.clearTimer(sessionId);

    try {
      QuizSnapshot snapshot = snapshotService.loadSnapshot(sessionId);
      stateStore.cleanupSessionKeys(sessionId, null);
      scoringStore.cleanupScoringKeys(sessionId, snapshot);
    } catch (Exception e) {
      log.warn("Redis cleanup failed for abandoned session {}", sessionId, e);
    }

    participantAnswerRepository.deleteBySessionIdIn(List.of(sessionId));
    participantRepository.deleteBySessionIdIn(List.of(sessionId));
    sessionRepository.deleteById(sessionId);
  }

  public SessionStatus getSessionStatus(Long sessionId, Long userId) {
    QuizSession session = ownershipService.requireSessionOwner(sessionId, userId);
    return session.getStatus();
  }

  public LobbyStateResponse getLobbyState(Long sessionId, Long userId) {
    QuizSession session = ownershipService.requireSessionOwner(sessionId, userId);
    long participantCount = stateStore.getParticipantCount(sessionId);
    if (participantCount == 0) {
      participantCount = participantRepository.countBySessionId(sessionId);
    }
    List<PlayerInfo> players =
        participantRepository.findBySessionIdOrderByIdAsc(sessionId).stream()
            .map(p -> new PlayerInfo(p.getId(), p.getDisplayName()))
            .toList();
    return new LobbyStateResponse(
        session.getStatus().name(),
        participantCount,
        session.getJoinCode(),
        session.getQuiz().getTitle(),
        players);
  }

  public HostSessionSyncResponse getHostSyncState(Long sessionId, Long userId) {
    QuizSession session = ownershipService.requireSessionOwner(sessionId, userId);
    QuizSnapshot snapshot = snapshotService.loadSnapshot(sessionId);
    boolean active = session.getStatus() == SessionStatus.ACTIVE;

    SessionStateRedisRepository.RejoinContext ctx = stateStore.readRejoinContext(sessionId);
    int participantCount =
        ctx.participantCount() != 0
            ? ctx.participantCount()
            : (int) participantRepository.countBySessionId(sessionId);

    HostSessionSyncResponse.Question currentQuestion = null;
    HostSessionSyncResponse.CurrentPassage currentPassage = null;
    List<QuizSnapshot.QuestionSnapshot> onScreen = List.of();

    if (active && ctx.currentPassageId() != null) {
      QuizSnapshot.PassageSnapshot passage = snapshot.requirePassage(ctx.currentPassageId());
      onScreen = snapshot.subQuestionsOf(passage);
      currentPassage =
          new HostSessionSyncResponse.CurrentPassage(
              passage.id(),
              passage.text(),
              passage.timerMode().name(),
              snapshot.questionPosition(onScreen.getFirst().id()),
              snapshot.questions().size(),
              passage.timeLimitSeconds(),
              onScreen.getFirst().effectiveDisplayMode().name(),
              onScreen.stream().map(q -> toHostQuestion(q, snapshot)).toList());
    } else if (active && ctx.currentQuestionId() != null) {
      QuizSnapshot.QuestionSnapshot question = snapshot.requireQuestion(ctx.currentQuestionId());
      onScreen = List.of(question);
      currentQuestion = toHostQuestion(question, snapshot);
    }

    Map<Long, QuestionStats> questionStatsById = new LinkedHashMap<>();
    for (QuizSnapshot.QuestionSnapshot question : onScreen) {
      questionStatsById.put(
          question.id(),
          QuestionStats.forHost(
              question,
              scoringStore.answerStats(sessionId, question.id(), participantCount),
              ctx.questionLifecycle()));
    }

    return new HostSessionSyncResponse(
        sessionId,
        session.getStatus().name(),
        ctx.questionLifecycle(),
        session.getJoinCode(),
        participantCount,
        currentQuestion,
        currentPassage,
        questionStatsById,
        active ? leaderboardService.standings(sessionId) : List.of(),
        ctx.timeLeftSeconds(),
        ScoringRules.of(snapshot),
        active ? stateStore.getScene(sessionId) : StageScene.QUESTION);
  }

  /**
   * Standings can only go up once the question is reviewed, so they never reveal anything early.
   */
  public void setScene(Long sessionId, StageScene scene, Long userId) {
    ownershipService.requireSessionOwner(sessionId, userId);
    transitions.run(
        sessionId,
        () -> {
          if (stateStore.getStatus(sessionId) != SessionStatus.ACTIVE) {
            throw AppException.conflict("The big screen only changes scene during the quiz");
          }
          if (scene == StageScene.STANDINGS
              && stateStore.getQuestionState(sessionId) != QuestionLifecycleState.REVIEWING) {
            throw AppException.conflict("Standings can go up once the question is reviewed");
          }
          stateStore.setScene(sessionId, scene);
          eventPublisher.publishScene(sessionId, scene);
        });
  }

  public void removeParticipant(Long sessionId, Long participantId, Long userId) {
    QuizSession session = ownershipService.requireSessionOwner(sessionId, userId);
    if (session.getStatus() == SessionStatus.ENDED) {
      throw AppException.conflict("This session has ended");
    }
    transitions.run(
        sessionId, () -> participantService.removeParticipant(sessionId, participantId));
  }

  private String generateJoinCode() {
    for (int attempt = 0; attempt < 10; attempt++) {
      StringBuilder code = new StringBuilder(6);
      for (int i = 0; i < 6; i++) {
        code.append(JOIN_CODE_CHARS.charAt(SECURE_RANDOM.nextInt(JOIN_CODE_CHARS.length())));
      }
      String candidate = code.toString();
      if (stateStore.tryReserveJoinCode(candidate)) {
        return candidate;
      }
    }
    throw AppException.internalError("Failed to generate unique join code");
  }

  private HostSessionSyncResponse.Question toHostQuestion(
      QuizSnapshot.QuestionSnapshot question, QuizSnapshot snapshot) {
    HostSessionSyncResponse.PassageInfo passageInfo = null;
    if (question.passageId() != null) {
      QuizSnapshot.PassageSnapshot passage = snapshot.requirePassage(question.passageId());
      passageInfo = new HostSessionSyncResponse.PassageInfo(passage.id(), passage.text());
    }
    return new HostSessionSyncResponse.Question(
        question.id(),
        question.text(),
        question.questionType().name(),
        snapshot.questionPosition(question.id()),
        snapshot.questions().size(),
        question.timeLimitSeconds(),
        question.effectiveDisplayMode().name(),
        passageInfo,
        OptionInfo.of(question),
        question.votesOnly());
  }

  private SessionResponse toResponse(QuizSession session) {
    return new SessionResponse(
        session.getId(),
        session.getQuiz().getId(),
        session.getJoinCode(),
        session.getStatus().name(),
        session.getStartedAt(),
        session.getEndedAt(),
        session.getCreatedAt());
  }
}
