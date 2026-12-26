package dev.hishaam.hermes.dto.ws;

import dev.hishaam.hermes.dto.session.OptionInfo;
import dev.hishaam.hermes.dto.session.SessionResultsResponse;
import dev.hishaam.hermes.entity.enums.StageScene;
import java.util.List;
import java.util.Map;

public final class WsPayloads {

  private WsPayloads() {}

  public enum EventType {
    QUESTION_DISPLAYED,
    PASSAGE_DISPLAYED,
    TIMER_START,
    QUESTION_FROZEN,
    PASSAGE_FROZEN,
    QUESTION_REVIEWED,
    PARTICIPANT_LEADERBOARD,
    SESSION_END,
    PARTICIPANT_JOINED,
    PARTICIPANT_LEFT,
    SCENE_CHANGED,
    ANSWER_UPDATE,
    ANSWER_REVEAL,
    LEADERBOARD_UPDATE,
    SCORING_CORRECTED,
    ANSWER_ACCEPTED,
    ANSWER_REJECTED
  }

  public record QuestionDisplayed(
      EventType event,
      Long questionId,
      String text,
      String questionType,
      List<OptionInfo> options,
      int questionIndex,
      int totalQuestions,
      PassageContext passage,
      String effectiveDisplayMode,
      boolean poll) {
    public QuestionDisplayed(
        Long questionId,
        String text,
        String questionType,
        List<OptionInfo> options,
        int questionIndex,
        int totalQuestions,
        PassageContext passage,
        String effectiveDisplayMode,
        boolean poll) {
      this(
          EventType.QUESTION_DISPLAYED,
          questionId,
          text,
          questionType,
          options,
          questionIndex,
          totalQuestions,
          passage,
          effectiveDisplayMode,
          poll);
    }
  }

  public record PassageContext(Long id, String text) {}

  public record PassageDisplayed(
      EventType event,
      Long passageId,
      String passageText,
      Integer timeLimitSeconds,
      List<SubQuestion> subQuestions,
      int questionIndex,
      int totalQuestions,
      String effectiveDisplayMode) {
    public PassageDisplayed(
        Long passageId,
        String passageText,
        Integer timeLimitSeconds,
        List<SubQuestion> subQuestions,
        int questionIndex,
        int totalQuestions,
        String effectiveDisplayMode) {
      this(
          EventType.PASSAGE_DISPLAYED,
          passageId,
          passageText,
          timeLimitSeconds,
          subQuestions,
          questionIndex,
          totalQuestions,
          effectiveDisplayMode);
    }
  }

  public record SubQuestion(
      Long questionId, String text, String questionType, List<OptionInfo> options, boolean poll) {}

  /**
   * {@code questionId} is set for a single question, {@code passageId} for an ENTIRE_PASSAGE block.
   */
  public record TimerStart(EventType event, Long questionId, Long passageId, int timeLimitSeconds) {
    public TimerStart(Long questionId, Long passageId, int timeLimitSeconds) {
      this(EventType.TIMER_START, questionId, passageId, timeLimitSeconds);
    }
  }

  public record QuestionFrozen(EventType event, Long questionId) {
    public QuestionFrozen(Long questionId) {
      this(EventType.QUESTION_FROZEN, questionId);
    }
  }

  public record PassageFrozen(EventType event, Long passageId, List<Long> subQuestionIds) {
    public PassageFrozen(Long passageId, List<Long> subQuestionIds) {
      this(EventType.PASSAGE_FROZEN, passageId, subQuestionIds);
    }
  }

  /** {@code scores} holds what each participant who answered earned, by participant id. */
  public record QuestionReviewed(
      EventType event,
      Long questionId,
      List<Long> correctOptionIds,
      Map<Long, Integer> optionPoints,
      Map<Long, Integer> scores) {
    public QuestionReviewed(
        Long questionId,
        List<Long> correctOptionIds,
        Map<Long, Integer> optionPoints,
        Map<Long, Integer> scores) {
      this(EventType.QUESTION_REVIEWED, questionId, correctOptionIds, optionPoints, scores);
    }
  }

  public record ParticipantLeaderboard(
      EventType event, List<ParticipantLeaderboardEntry> leaderboard, long totalParticipants) {
    public ParticipantLeaderboard(
        List<ParticipantLeaderboardEntry> leaderboard, long totalParticipants) {
      this(EventType.PARTICIPANT_LEADERBOARD, leaderboard, totalParticipants);
    }
  }

  public record ParticipantLeaderboardEntry(
      long participantId, int rank, String displayName, long score) {}

  public record SessionEnd(EventType event) {
    public SessionEnd() {
      this(EventType.SESSION_END);
    }
  }

  public record SessionEndAnalytics(
      EventType event,
      List<SessionResultsResponse.LeaderboardEntry> leaderboard,
      long totalParticipants) {
    public SessionEndAnalytics(
        List<SessionResultsResponse.LeaderboardEntry> leaderboard, long totalParticipants) {
      this(EventType.SESSION_END, leaderboard, totalParticipants);
    }
  }

  public record ParticipantJoined(
      EventType event, long count, Long participantId, String displayName) {
    public ParticipantJoined(long count, Long participantId, String displayName) {
      this(EventType.PARTICIPANT_JOINED, count, participantId, displayName);
    }
  }

  public record ParticipantLeft(EventType event, long count, Long participantId) {
    public ParticipantLeft(long count, Long participantId) {
      this(EventType.PARTICIPANT_LEFT, count, participantId);
    }
  }

  public record SceneChanged(EventType event, StageScene scene) {
    public SceneChanged(StageScene scene) {
      this(EventType.SCENE_CHANGED, scene);
    }
  }

  public record AnswerUpdate(
      EventType event,
      Long questionId,
      Map<Long, Long> counts,
      long totalAnswered,
      long totalParticipants,
      long totalLockedIn) {
    public AnswerUpdate(
        Long questionId,
        Map<Long, Long> counts,
        long totalAnswered,
        long totalParticipants,
        long totalLockedIn) {
      this(
          EventType.ANSWER_UPDATE,
          questionId,
          counts,
          totalAnswered,
          totalParticipants,
          totalLockedIn);
    }
  }

  public record LeaderboardUpdate(
      EventType event, List<SessionResultsResponse.LeaderboardEntry> leaderboard) {
    public LeaderboardUpdate(List<SessionResultsResponse.LeaderboardEntry> leaderboard) {
      this(EventType.LEADERBOARD_UPDATE, leaderboard);
    }
  }

  /** The answer distribution BLIND and CODE_DISPLAY held back, sent after grading. */
  public record AnswerReveal(
      EventType event,
      Long questionId,
      Map<Long, Long> counts,
      long totalAnswered,
      long totalParticipants) {
    public AnswerReveal(
        Long questionId, Map<Long, Long> counts, long totalAnswered, long totalParticipants) {
      this(EventType.ANSWER_REVEAL, questionId, counts, totalAnswered, totalParticipants);
    }
  }

  public record AnswerAccepted(
      EventType event, String clientRequestId, Long questionId, boolean lockedIn) {
    public AnswerAccepted(String clientRequestId, Long questionId, boolean lockedIn) {
      this(EventType.ANSWER_ACCEPTED, clientRequestId, questionId, lockedIn);
    }
  }

  public record AnswerRejected(
      EventType event,
      String clientRequestId,
      Long questionId,
      String code,
      String message,
      boolean lockedIn) {
    public AnswerRejected(
        String clientRequestId, Long questionId, String code, String message, boolean lockedIn) {
      this(EventType.ANSWER_REJECTED, clientRequestId, questionId, code, message, lockedIn);
    }
  }

  public record ScoringCorrected(
      EventType event,
      Long questionId,
      List<Long> correctOptionIds,
      Map<Long, Integer> optionPoints,
      Map<Long, Integer> scores) {
    public ScoringCorrected(
        Long questionId,
        List<Long> correctOptionIds,
        Map<Long, Integer> optionPoints,
        Map<Long, Integer> scores) {
      this(EventType.SCORING_CORRECTED, questionId, correctOptionIds, optionPoints, scores);
    }
  }
}
