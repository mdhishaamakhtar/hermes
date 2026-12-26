package dev.hishaam.hermes.service.session;

import dev.hishaam.hermes.exception.AppException;
import dev.hishaam.hermes.repository.redis.SessionStateRedisRepository;
import java.time.Duration;
import org.springframework.stereotype.Component;

/**
 * Runs one session's transitions one at a time, across threads and instances. Each checks the
 * lifecycle and then acts on it, so two that overlap could both pass the check: two "next" presses
 * would skip a question. A clicker that sends its key twice makes that ordinary. The second caller
 * sees the first one's result and is refused.
 */
@Component
public class SessionTransitions {

  /** Longer than any transition takes, grading a large session included. */
  static final Duration LOCK_TTL = Duration.ofSeconds(30);

  private static final Duration HOST_WAIT = Duration.ofSeconds(5);
  private static final Duration POLL = Duration.ofMillis(20);

  private final SessionStateRedisRepository stateStore;

  public SessionTransitions(SessionStateRedisRepository stateStore) {
    this.stateStore = stateStore;
  }

  public void run(Long sessionId, Runnable transition) {
    runWaiting(sessionId, HOST_WAIT, transition);
  }

  /** For a transition that must not be skipped, such as the timer expiring. */
  public void runPatiently(Long sessionId, Runnable transition) {
    runWaiting(sessionId, LOCK_TTL, transition);
  }

  private void runWaiting(Long sessionId, Duration wait, Runnable transition) {
    String token = acquire(sessionId, wait);
    try {
      transition.run();
    } finally {
      stateStore.unlockTransitions(sessionId, token);
    }
  }

  private String acquire(Long sessionId, Duration wait) {
    long deadline = System.nanoTime() + wait.toNanos();
    while (true) {
      String token = stateStore.tryLockTransitions(sessionId, LOCK_TTL);
      if (token != null) return token;
      if (System.nanoTime() >= deadline) {
        throw AppException.conflict("The session is busy with another change. Try again.");
      }
      try {
        Thread.sleep(POLL);
      } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
        throw AppException.conflict("Interrupted while waiting for the session");
      }
    }
  }
}
