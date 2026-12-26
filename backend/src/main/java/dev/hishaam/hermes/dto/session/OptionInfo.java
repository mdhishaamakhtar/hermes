package dev.hishaam.hermes.dto.session;

import java.util.List;

/** Never carries the point value: players see this during a live question. */
public record OptionInfo(Long id, String text, int orderIndex) {

  public static List<OptionInfo> of(QuizSnapshot.QuestionSnapshot question) {
    return question.options().stream()
        .map(o -> new OptionInfo(o.id(), o.text(), o.orderIndex()))
        .toList();
  }
}
