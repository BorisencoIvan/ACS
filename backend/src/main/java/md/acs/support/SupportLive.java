package md.acs.support;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import jakarta.servlet.http.HttpSession;
import md.acs.accounts.Account;
import md.acs.accounts.Account.Role;
import md.acs.accounts.AccountSessions;
import md.acs.support.SupportRequests.RequestView;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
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

    private final Map<UUID, Ticket> tickets = new ConcurrentHashMap<>();
    private final Map<String, Connection> connections = new ConcurrentHashMap<>();

    public UUID issue(Account account, HttpSession session) {
        Instant now = Instant.now();
        tickets.values().removeIf(ticket -> !ticket.expiresAt().isAfter(now));
        UUID id = UUID.randomUUID();
        tickets.put(id, new Ticket(account, session, session.getId(), now.plusSeconds(30)));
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

        Ticket ticket = takeTicket(request.getHeaders().getFirst("Sec-WebSocket-Protocol"));
        if (ticket == null || !ticket.expiresAt().isAfter(Instant.now()) || !ticket.isCurrent()) {
            response.setStatusCode(HttpStatus.UNAUTHORIZED);
            return false;
        }
        attributes.put(TICKET_ATTRIBUTE, ticket);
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

    public void changed(RequestView request, boolean queueChanged) {
        for (Connection connection : connections.values()) {
            Account account = connection.ticket().account();
            if (!connection.ticket().isCurrent()) {
                disconnect(connection.socket(), CloseStatus.POLICY_VIOLATION);
                continue;
            }
            boolean seesQueue = account.role() == Role.MASTER && (queueChanged || request.masterId() == null);
            if (account.id().equals(request.customerId()) || account.id().equals(request.masterId()) || seesQueue) {
                try {
                    connection.socket().sendMessage(CHANGED);
                } catch (IOException | RuntimeException failure) {
                    disconnect(connection.socket(), CloseStatus.SERVER_ERROR);
                }
            }
        }
    }

    private Ticket takeTicket(String header) {
        if (header == null) return null;
        for (String value : header.split(",")) {
            String protocol = value.strip();
            if (!protocol.startsWith(TICKET_PREFIX)) continue;
            try {
                return tickets.remove(UUID.fromString(protocol.substring(TICKET_PREFIX.length())));
            } catch (IllegalArgumentException invalid) {
                return null;
            }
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

    private record Ticket(Account account, HttpSession session, String sessionId, Instant expiresAt) {
        private boolean isCurrent() {
            return AccountSessions.isSessionCurrent(session, sessionId, account);
        }
    }

    private record Connection(WebSocketSession socket, Ticket ticket) {}
}
