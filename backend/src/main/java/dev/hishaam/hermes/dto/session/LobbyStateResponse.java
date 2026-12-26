package dev.hishaam.hermes.dto.session;

import java.util.List;

public record LobbyStateResponse(
    String status,
    long participantCount,
    String joinCode,
    String quizTitle,
    List<PlayerInfo> players) {}
