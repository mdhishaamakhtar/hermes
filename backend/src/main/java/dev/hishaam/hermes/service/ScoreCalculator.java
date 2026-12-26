package dev.hishaam.hermes.service;

import dev.hishaam.hermes.dto.session.QuizSnapshot;
import dev.hishaam.hermes.entity.ParticipantAnswer;
import dev.hishaam.hermes.entity.enums.QuestionType;
import java.time.OffsetDateTime;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import org.springframework.stereotype.Service;

@Service
public class ScoreCalculator {

  /** The share of a right answer's points that speed scoring can take away, over the timer. */
  static final double SPEED_SHARE = 0.5;

  /**
   * Negative totals are clamped to zero. Speed scoring gives {@code raw × (1 − 0.5 × elapsed /
   * limit)}, so the answer's time must be set first.
   */
  public int computeScore(
      ParticipantAnswer answer, QuizSnapshot.QuestionSnapshot question, boolean speedScoring) {
    if (question.votesOnly()) {
      return 0;
    }
    Map<Long, Integer> pointsByOptionId = question.optionPoints();

    int rawScore =
        answer.getSelectedOptionIds().stream()
            .map(pointsByOptionId::get)
            .filter(Objects::nonNull)
            .mapToInt(Integer::intValue)
            .sum();

    if (rawScore <= 0) {
      return 0;
    }
    if (!speedScoring || answer.getAnswerTimeMs() == null || question.timeLimitSeconds() <= 0) {
      return rawScore;
    }
    double elapsed =
        Math.min(1.0, answer.getAnswerTimeMs() / (question.timeLimitSeconds() * 1000.0));
    return (int) Math.round(rawScore * (1 - SPEED_SHARE * elapsed));
  }

  /**
   * On a single-select question any scoring option is right: a correction can leave more than one
   * worth points, and a player can only choose one.
   */
  public boolean isCorrectSelection(
      ParticipantAnswer answer, QuizSnapshot.QuestionSnapshot question) {
    if (answer == null || question == null || question.votesOnly()) {
      return false;
    }

    Set<Long> selectedOptionIds = answer.getSelectedOptionIds();
    if (selectedOptionIds.isEmpty()) {
      return false;
    }
    Set<Long> correctOptionIds = Set.copyOf(question.correctOptionIds());
    return question.questionType() == QuestionType.SINGLE_SELECT
        ? correctOptionIds.containsAll(selectedOptionIds)
        : selectedOptionIds.equals(correctOptionIds);
  }

  public long computeAnswerTimeMs(
      OffsetDateTime answeredAt, long timerStartedAtEpochMs, int timeLimitSeconds) {
    long answeredAtMs = answeredAt.toInstant().toEpochMilli();
    long elapsed = answeredAtMs - timerStartedAtEpochMs;
    long maxMs = (long) timeLimitSeconds * 1000;
    return Math.clamp(elapsed, 0L, maxMs);
  }
}
