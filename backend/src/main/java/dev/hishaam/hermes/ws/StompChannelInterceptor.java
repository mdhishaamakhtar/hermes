package dev.hishaam.hermes.ws;

import dev.hishaam.hermes.repository.QuizSessionRepository;
import dev.hishaam.hermes.repository.UserRepository;
import dev.hishaam.hermes.security.JwtUtil;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Lazy;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.stereotype.Component;

/**
 * STOMP channel interceptor that handles authentication and subscription authorization.
 *
 * <p>On {@code CONNECT}: extracts a Bearer JWT from the {@code Authorization} header and sets the
 * STOMP principal. Anonymous clients fall back to a {@code ws:<sessionId>} principal so every
 * connection has a non-null principal.
 *
 * <p>On {@code SUBSCRIBE}: restricts {@code /topic/session.{id}.analytics} to the session's owning
 * organizer. All other destinations are open.
 *
 * <p>On {@code SEND}: only application destinations ({@code /app/**}) are accepted. A frame a
 * client addresses straight to {@code /topic/**} or {@code /queue/**} would otherwise be handed to
 * the broker and fanned out to every subscriber, letting anyone forge a session event.
 */
@Component
public class StompChannelInterceptor implements ChannelInterceptor {

  private static final Logger log = LoggerFactory.getLogger(StompChannelInterceptor.class);
  private static final Pattern ORGANISER_TOPIC =
      Pattern.compile("^/topic/session\\.(\\d+)\\.analytics$");
  private static final String APPLICATION_PREFIX = "/app/";

  private final JwtUtil jwtUtil;
  private final UserRepository userRepository;
  private final QuizSessionRepository sessionRepository;
  private final MessageChannel clientOutboundChannel;

  public StompChannelInterceptor(
      JwtUtil jwtUtil,
      UserRepository userRepository,
      @Lazy QuizSessionRepository sessionRepository,
      @Lazy @Qualifier("clientOutboundChannel") MessageChannel clientOutboundChannel) {
    this.jwtUtil = jwtUtil;
    this.userRepository = userRepository;
    this.sessionRepository = sessionRepository;
    this.clientOutboundChannel = clientOutboundChannel;
  }

  @Override
  public Message<?> preSend(Message<?> message, MessageChannel channel) {
    StompHeaderAccessor accessor =
        MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
    if (accessor == null) return message;

    if (StompCommand.CONNECT.equals(accessor.getCommand())) {
      String authHeader = accessor.getFirstNativeHeader("Authorization");
      if (authHeader != null && authHeader.startsWith("Bearer ")) {
        String token = authHeader.substring(7);
        if (jwtUtil.isValid(token)) {
          String email = jwtUtil.extractEmail(token);
          accessor.setUser(() -> email);
        }
      }
      if (accessor.getUser() == null) {
        String sessionId = accessor.getSessionId();
        accessor.setUser(() -> sessionId != null ? "ws:" + sessionId : "ws:anonymous");
      }
    } else if (StompCommand.SEND.equals(accessor.getCommand())) {
      String destination = accessor.getDestination();
      if (destination == null || !destination.startsWith(APPLICATION_PREFIX)) {
        return refuse(accessor, "Clients may only send to /app destinations, not " + destination);
      }
    } else if (StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
      String destination = accessor.getDestination();
      if (destination == null) return message;

      Matcher matcher = ORGANISER_TOPIC.matcher(destination);
      if (matcher.matches()) {
        Long sessionId = Long.parseLong(matcher.group(1));
        String principal = accessor.getUser() != null ? accessor.getUser().getName() : null;
        if (principal == null) {
          return refuse(accessor, "Authentication required for " + destination);
        }
        var userOpt = userRepository.findByEmail(principal);
        if (userOpt.isEmpty()) {
          return refuse(accessor, "User not found");
        }
        var sessionOpt = sessionRepository.findByIdWithOwner(sessionId);
        if (sessionOpt.isEmpty()) {
          return refuse(accessor, "Session not found");
        }
        var session = sessionOpt.get();
        Long ownerId = session.getQuiz().getEvent().getUser().getId();
        if (!ownerId.equals(userOpt.get().getId())) {
          return refuse(accessor, "Forbidden: session not owned by user");
        }
      }
    }

    return message;
  }

  /**
   * Drops the frame and tells the client why, which also closes its connection. Throwing would only
   * be logged: frames are handled in receive order, on a path that swallows exceptions.
   */
  private Message<?> refuse(StompHeaderAccessor refused, String reason) {
    log.warn("Refused {}: {}", refused.getCommand(), reason);
    StompHeaderAccessor error = StompHeaderAccessor.create(StompCommand.ERROR);
    error.setSessionId(refused.getSessionId());
    error.setMessage(reason);
    clientOutboundChannel.send(
        MessageBuilder.createMessage(new byte[0], error.getMessageHeaders()));
    return null;
  }
}
