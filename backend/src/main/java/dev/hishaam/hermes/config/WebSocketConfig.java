package dev.hishaam.hermes.config;

import dev.hishaam.hermes.ws.StompChannelInterceptor;
import io.netty.channel.ChannelOption;
import io.netty.channel.socket.nio.NioChannelOption;
import java.net.InetSocketAddress;
import jdk.net.ExtendedSocketOptions;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.simp.stomp.StompReactorNettyCodec;
import org.springframework.messaging.tcp.reactor.ReactorNettyTcpClient;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.web.socket.config.annotation.*;

/**
 * STOMP over the in-memory simple broker, or relayed to an external one, chosen by {@code
 * app.stomp.broker.mode}. The simple broker keeps subscriptions in the process that owns the
 * WebSocket, so more than one replica needs the relay.
 *
 * <p>Without heartbeats, a socket that dies quietly (a phone that slept, an idle proxy) is never
 * noticed by either end.
 */
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

  private static final String MODE_RELAY = "relay";

  /** Heartbeat interval each way; the frontend client uses the same. */
  private static final long HEARTBEAT_MS = 10_000;

  private final StompChannelInterceptor stompChannelInterceptor;
  private final TaskScheduler heartbeatScheduler;

  @Value("${app.cors.allowed-origin}")
  private String allowedOrigin;

  @Value("${app.stomp.broker.mode:simple}")
  private String brokerMode;

  @Value("${app.stomp.broker-relay.host}")
  private String brokerRelayHost;

  @Value("${app.stomp.broker-relay.port}")
  private int brokerRelayPort;

  @Value("${app.stomp.broker-relay.virtual-host}")
  private String brokerRelayVirtualHost;

  @Value("${app.stomp.broker-relay.client-login}")
  private String brokerRelayClientLogin;

  @Value("${app.stomp.broker-relay.client-passcode}")
  private String brokerRelayClientPasscode;

  @Value("${app.stomp.broker-relay.system-login}")
  private String brokerRelaySystemLogin;

  @Value("${app.stomp.broker-relay.system-passcode}")
  private String brokerRelaySystemPasscode;

  /**
   * The scheduler is the broker's own, defined by the configuration this class customises; it is
   * lazy because that configuration is still being built when this one is created.
   */
  public WebSocketConfig(
      StompChannelInterceptor stompChannelInterceptor,
      @Lazy @Qualifier("messageBrokerTaskScheduler") TaskScheduler heartbeatScheduler) {
    this.stompChannelInterceptor = stompChannelInterceptor;
    this.heartbeatScheduler = heartbeatScheduler;
  }

  @Override
  public void registerStompEndpoints(StompEndpointRegistry registry) {
    registry.addEndpoint("/ws-hermes").setAllowedOrigins(allowedOrigin);
    // One client's frames are otherwise handled in parallel. A player who changes their mind sends
    // two answers, and if both arrive at once the older could be saved last and graded.
    registry.setPreserveReceiveOrder(true);
  }

  @Override
  public void configureMessageBroker(MessageBrokerRegistry config) {
    config.setApplicationDestinationPrefixes("/app");

    if (!MODE_RELAY.equalsIgnoreCase(brokerMode)) {
      config
          .enableSimpleBroker("/topic", "/queue")
          .setHeartbeatValue(new long[] {HEARTBEAT_MS, HEARTBEAT_MS})
          .setTaskScheduler(heartbeatScheduler);
      return;
    }

    // Keepalive survives Railway's idle-connection proxy (~60s). The address supplier re-resolves
    // DNS on every reconnect, since the broker's IP changes when its container restarts
    // (SPR-13702).
    ReactorNettyTcpClient<byte[]> tcpClient =
        new ReactorNettyTcpClient<>(
            client ->
                client
                    .remoteAddress(() -> new InetSocketAddress(brokerRelayHost, brokerRelayPort))
                    .option(ChannelOption.SO_KEEPALIVE, true)
                    .option(NioChannelOption.of(ExtendedSocketOptions.TCP_KEEPIDLE), 30)
                    .option(NioChannelOption.of(ExtendedSocketOptions.TCP_KEEPINTERVAL), 10)
                    .option(NioChannelOption.of(ExtendedSocketOptions.TCP_KEEPCOUNT), 3)
                    .option(ChannelOption.CONNECT_TIMEOUT_MILLIS, 5000),
            new StompReactorNettyCodec());

    config
        .enableStompBrokerRelay("/topic", "/queue")
        .setTcpClient(tcpClient)
        .setRelayHost(brokerRelayHost)
        .setRelayPort(brokerRelayPort)
        .setVirtualHost(brokerRelayVirtualHost)
        .setClientLogin(brokerRelayClientLogin)
        .setClientPasscode(brokerRelayClientPasscode)
        .setSystemLogin(brokerRelaySystemLogin)
        .setSystemPasscode(brokerRelaySystemPasscode)
        .setSystemHeartbeatSendInterval(10000)
        .setSystemHeartbeatReceiveInterval(10000);
  }

  @Override
  public void configureClientInboundChannel(ChannelRegistration registration) {
    registration.interceptors(stompChannelInterceptor);
  }
}
