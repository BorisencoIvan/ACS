package md.acs.support;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration(proxyBeanMethods = false)
@EnableWebSocket
public class SupportWebSockets implements WebSocketConfigurer {
    private final SupportLive live;

    public SupportWebSockets(SupportLive live) {
        this.live = live;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(live, "/api/support/live").addInterceptors(live)
                .setAllowedOrigins(SupportLive.DESKTOP_ORIGIN);
    }
}
