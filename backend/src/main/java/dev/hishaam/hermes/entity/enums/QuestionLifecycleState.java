package dev.hishaam.hermes.entity.enums;

/**
 * DISPLAYED (timer not started) → TIMED (accepting answers) → REVIEWING (answers frozen and
 * graded).
 */
public enum QuestionLifecycleState {
  DISPLAYED,
  TIMED,
  REVIEWING
}
