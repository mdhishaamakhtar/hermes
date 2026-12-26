package dev.hishaam.hermes.service.session;

import dev.hishaam.hermes.dto.session.QuizSnapshot;
import java.util.List;

/**
 * A single question, or an ENTIRE_PASSAGE block whose sub-questions are timed, frozen and graded
 * together.
 */
sealed interface CurrentTarget {

  List<Long> questionIds();

  Integer timeLimitSeconds();

  record Question(QuizSnapshot.QuestionSnapshot question) implements CurrentTarget {
    @Override
    public List<Long> questionIds() {
      return List.of(question.id());
    }

    @Override
    public Integer timeLimitSeconds() {
      return question.timeLimitSeconds();
    }
  }

  record Passage(QuizSnapshot.PassageSnapshot passage) implements CurrentTarget {
    @Override
    public List<Long> questionIds() {
      return passage.subQuestionIds();
    }

    @Override
    public Integer timeLimitSeconds() {
      return passage.timeLimitSeconds();
    }
  }
}
