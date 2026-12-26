package dev.hishaam.hermes.unit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.groups.Tuple.tuple;

import dev.hishaam.hermes.dto.session.SessionResultsResponse.LeaderboardEntry;
import dev.hishaam.hermes.entity.Participant;
import dev.hishaam.hermes.repository.ParticipantAnswerRepository.ParticipantTotal;
import dev.hishaam.hermes.util.LeaderboardBuilder;
import java.util.List;
import org.junit.jupiter.api.Test;

class LeaderboardBuilderTest {

  @Test
  void ranksParticipantsByScoreInDescendingOrder() {
    List<LeaderboardEntry> ranked =
        LeaderboardBuilder.rank(
            List.of(participant(20L, "Noah"), participant(10L, "Ava"), participant(30L, "Mia")),
            List.of(total(30L, 5, 900), total(20L, 15, 100), total(10L, 30, 5000)));

    assertThat(ranked)
        .extracting(
            LeaderboardEntry::rank,
            LeaderboardEntry::participantId,
            LeaderboardEntry::displayName,
            LeaderboardEntry::score)
        .containsExactly(
            tuple(1, 10L, "Ava", 30L), tuple(2, 20L, "Noah", 15L), tuple(3, 30L, "Mia", 5L));
  }

  @Test
  void breaksScoreTiesByAnswerTimeAndThenByJoinOrder() {
    List<LeaderboardEntry> ranked =
        LeaderboardBuilder.rank(
            List.of(
                participant(1L, "Slow"),
                participant(2L, "Fast"),
                participant(4L, "Level, joined later"),
                participant(3L, "Level, joined earlier")),
            List.of(
                total(1L, 12, 8000), total(2L, 12, 2000), total(3L, 7, 400), total(4L, 7, 400)));

    assertThat(ranked)
        .extracting(LeaderboardEntry::rank, LeaderboardEntry::displayName)
        .containsExactly(
            tuple(1, "Fast"),
            tuple(2, "Slow"),
            tuple(3, "Level, joined earlier"),
            tuple(4, "Level, joined later"));
  }

  @Test
  void participantsWithoutAnyGradedAnswersAreRankedOnZero() {
    List<LeaderboardEntry> ranked =
        LeaderboardBuilder.rank(
            List.of(participant(1L, "Silent"), participant(2L, "Scorer")),
            List.of(total(2L, 10, 1500)));

    assertThat(ranked)
        .extracting(LeaderboardEntry::rank, LeaderboardEntry::displayName, LeaderboardEntry::score)
        .containsExactly(tuple(1, "Scorer", 10L), tuple(2, "Silent", 0L));
  }

  @Test
  void everyoneOnZeroSharesTheRankAfterTheLastScorer() {
    List<LeaderboardEntry> ranked =
        LeaderboardBuilder.rank(
            List.of(
                participant(1L, "Silent"),
                participant(2L, "Scorer"),
                participant(3L, "Wrong but quick"),
                participant(4L, "Wrong and slow")),
            List.of(total(2L, 10, 1500), total(3L, 0, 900), total(4L, 0, 9000)));

    assertThat(ranked)
        .extracting(LeaderboardEntry::rank, LeaderboardEntry::displayName)
        .containsExactly(
            tuple(1, "Scorer"),
            tuple(2, "Silent"),
            tuple(2, "Wrong but quick"),
            tuple(2, "Wrong and slow"));
  }

  private static Participant participant(Long id, String name) {
    return Participant.builder().id(id).displayName(name).build();
  }

  private static ParticipantTotal total(Long participantId, long score, long answerTimeMs) {
    return new ParticipantTotal(participantId, score, answerTimeMs);
  }
}
