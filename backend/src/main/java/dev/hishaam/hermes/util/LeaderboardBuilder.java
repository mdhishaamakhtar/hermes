package dev.hishaam.hermes.util;

import dev.hishaam.hermes.dto.session.SessionResultsResponse.LeaderboardEntry;
import dev.hishaam.hermes.entity.Participant;
import dev.hishaam.hermes.repository.ParticipantAnswerRepository.ParticipantTotal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

public final class LeaderboardBuilder {

  private static final ParticipantTotal NOTHING_YET = new ParticipantTotal(null, 0, 0);

  private LeaderboardBuilder() {}

  /**
   * Ties go to the faster cumulative answer time, then join order. Everyone on zero shares one
   * rank: by answer time, a player who never answered would outrank one who answered wrongly.
   */
  public static List<LeaderboardEntry> rank(
      List<Participant> participants, List<ParticipantTotal> totals) {
    Map<Long, ParticipantTotal> totalsById =
        totals.stream()
            .collect(Collectors.toMap(ParticipantTotal::participantId, Function.identity()));
    Function<Participant, ParticipantTotal> totalOf =
        p -> totalsById.getOrDefault(p.getId(), NOTHING_YET);

    List<Participant> ordered =
        participants.stream()
            .sorted(
                Comparator.<Participant>comparingLong(p -> -totalOf.apply(p).score())
                    .thenComparingLong(
                        p -> totalOf.apply(p).score() > 0 ? totalOf.apply(p).answerTimeMs() : 0)
                    .thenComparing(Participant::getId))
            .toList();
    int scorers = (int) ordered.stream().filter(p -> totalOf.apply(p).score() > 0).count();

    List<LeaderboardEntry> leaderboard = new ArrayList<>(ordered.size());
    for (Participant participant : ordered) {
      long score = totalOf.apply(participant).score();
      leaderboard.add(
          new LeaderboardEntry(
              score > 0 ? leaderboard.size() + 1 : scorers + 1,
              participant.getId(),
              participant.getDisplayName(),
              score));
    }
    return leaderboard;
  }
}
