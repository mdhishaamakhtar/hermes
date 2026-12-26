package dev.hishaam.hermes.jobs;

import dev.hishaam.hermes.repository.redis.SessionStateRedisRepository;
import dev.hishaam.hermes.service.session.SessionEngine;
import dev.hishaam.hermes.service.session.SessionTransitions;
import org.quartz.DisallowConcurrentExecution;
import org.quartz.Job;
import org.quartz.JobDataMap;
import org.quartz.JobExecutionContext;
import org.quartz.JobExecutionException;

/**
 * The sequence taken at scheduling guards against stale firings: if the host moved on while this
 * was pending, it no-ops. Check and expiry both run under the session's transition lock.
 */
@DisallowConcurrentExecution
public class SessionTimeoutJob implements Job {

  public static final String SESSION_ID = "sessionId";
  public static final String EXPECTED_QUESTION_SEQUENCE = "expectedQuestionSequence";

  private final SessionStateRedisRepository stateStore;
  private final SessionEngine engine;
  private final SessionTransitions transitions;

  public SessionTimeoutJob(
      SessionStateRedisRepository stateStore,
      SessionEngine engine,
      SessionTransitions transitions) {
    this.stateStore = stateStore;
    this.engine = engine;
    this.transitions = transitions;
  }

  @Override
  public void execute(JobExecutionContext context) throws JobExecutionException {
    try {
      JobDataMap jobDataMap = context.getMergedJobDataMap();
      Long sessionId = jobDataMap.getLong(SESSION_ID);
      long expectedQuestionSequence = jobDataMap.getLong(EXPECTED_QUESTION_SEQUENCE);

      transitions.runPatiently(
          sessionId,
          () -> {
            if (stateStore.getQuestionSequence(sessionId) == expectedQuestionSequence) {
              engine.onTimerExpired(sessionId);
            }
          });
    } catch (Exception e) {
      throw new JobExecutionException("Failed to execute session timeout job", e);
    }
  }
}
