package md.acs.support;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import md.acs.accounts.Account;
import md.acs.accounts.Account.Role;
import md.acs.accounts.AccountSessions;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.SubProtocolCapable;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;
import org.springframework.web.util.WebUtils;

@Component
public class SupportLive extends TextWebSocketHandler implements SubProtocolCapable, HandshakeInterceptor {
    static final String DESKTOP_ORIGIN = "acs://shop";
    private static final String PROTOCOL = "acs-support";
    private static final String TICKET_PREFIX = "ticket.";
    private static final String TICKET_ATTRIBUTE = SupportLive.class.getName() + ".ticket";
    private static final TextMessage CHANGED = new TextMessage("changed");

    private final AccountSessions sessions;
    private final JdbcClient jdbc;
    private final Map<String, Connection> connections = new ConcurrentHashMap<>();

    public SupportLive(AccountSessions sessions, JdbcClient jdbc) {
        this.sessions = sessions;
        this.jdbc = jdbc;
    }

    public UUID issue(String sessionId) {
        UUID id = UUID.randomUUID();
        jdbc.sql("DELETE FROM support_live_tickets WHERE expires_at <= clock_timestamp()").update();
        jdbc.sql("INSERT INTO support_live_tickets (id, session_id) VALUES (?, ?)")
                .params(id, sessionId).update();
        return id;
    }

    @Override
    public List<String> getSubProtocols() {
        return List.of(PROTOCOL);
    }

    @Override
    public boolean beforeHandshake(ServerHttpRequest request, ServerHttpResponse response, WebSocketHandler handler,
                                   Map<String, Object> attributes) {
        String origin = request.getHeaders().getOrigin();
        if (!DESKTOP_ORIGIN.equals(origin) && !WebUtils.isSameOrigin(request)) {
            response.setStatusCode(HttpStatus.FORBIDDEN);
            return false;
        }

        String sessionId = takeTicket(request.getHeaders().getFirst("Sec-WebSocket-Protocol"));
        Account account = sessionId == null ? null : sessions.supportAccountForSession(sessionId);
        if (account == null) {
            response.setStatusCode(HttpStatus.UNAUTHORIZED);
            return false;
        }
        attributes.put(TICKET_ATTRIBUTE, new Ticket(account, sessionId));
        return true;
    }

    @Override
    public void afterHandshake(ServerHttpRequest request, ServerHttpResponse response, WebSocketHandler handler,
                               Exception failure) {}

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        session.setTextMessageSizeLimit(128);
        session.setBinaryMessageSizeLimit(128);
        Ticket ticket = (Ticket) session.getAttributes().get(TICKET_ATTRIBUTE);
        connections.put(session.getId(), new Connection(
                new ConcurrentWebSocketSessionDecorator(session, 2000, 1024), ticket));
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        connections.remove(session.getId());
    }

    void changed(UUID customerId, UUID masterId, boolean queueChanged) {
        for (Connection connection : connections.values()) {
            Ticket ticket = connection.ticket();
            Account account = ticket.account();
            boolean seesQueue = account.role() == Role.MASTER && queueChanged;
            if (!account.id().equals(customerId) && !account.id().equals(masterId) && !seesQueue) continue;

            Account current = sessions.supportAccountForSession(ticket.sessionId());
            if (current == null || !account.id().equals(current.id()) || account.role() != current.role()) {
                disconnect(connection.socket(), CloseStatus.POLICY_VIOLATION);
                continue;
            }
            try {
                connection.socket().sendMessage(CHANGED);
            } catch (IOException | RuntimeException failure) {
                disconnect(connection.socket(), CloseStatus.SERVER_ERROR);
            }
        }
    }

    void reconnectClients() {
        for (Connection connection : connections.values()) disconnect(connection.socket(), CloseStatus.SERVICE_RESTARTED);
    }

    private String takeTicket(String header) {
        if (header == null) return null;
        for (String value : header.split(",")) {
            String protocol = value.strip();
            if (!protocol.startsWith(TICKET_PREFIX)) continue;
            UUID id;
            try {
                id = UUID.fromString(protocol.substring(TICKET_PREFIX.length()));
            } catch (IllegalArgumentException invalid) {
                return null;
            }
            return jdbc.sql("""
                    DELETE FROM support_live_tickets WHERE id = ? AND expires_at > clock_timestamp()
                    RETURNING session_id
                    """).param(id).query(String.class).optional().orElse(null);
        }
        return null;
    }

    private void disconnect(WebSocketSession session, CloseStatus status) {
        connections.remove(session.getId());
        try {
            session.close(status);
        } catch (IOException ignored) {
            // Соединение уже закрыто на стороне клиента.
        }
    }

    private record Ticket(Account account, String sessionId) {}

    private record Connection(WebSocketSession socket, Ticket ticket) {}
}
