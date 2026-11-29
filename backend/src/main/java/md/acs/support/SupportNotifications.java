package md.acs.support;

import java.sql.SQLException;
import java.util.UUID;

import javax.sql.DataSource;

import jakarta.annotation.PreDestroy;
import org.postgresql.PGConnection;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Component;

@Component
class SupportNotifications {
    private static final Logger LOG = LoggerFactory.getLogger(SupportNotifications.class);
    private final DataSource dataSource;
    private final SupportLive live;
    private Thread listener;

    SupportNotifications(DataSource dataSource, SupportLive live) {
        this.dataSource = dataSource;
        this.live = live;
    }

    @EventListener(ApplicationReadyEvent.class)
    void start() {
        listener = Thread.ofVirtual().name("acs-support-notifications").start(this::listen);
    }

    @PreDestroy
    void stop() {
        if (listener != null) listener.interrupt();
    }

    private void listen() {
        boolean interruptedConnection = false;
        while (!Thread.currentThread().isInterrupted()) {
            try (var connection = dataSource.getConnection(); var command = connection.createStatement()) {
                command.execute("LISTEN acs_support_changes");
                if (interruptedConnection) live.reconnectClients();
                interruptedConnection = false;
                try {
                    PGConnection postgres = connection.unwrap(PGConnection.class);
                    while (!Thread.currentThread().isInterrupted()) {
                        for (var notification : postgres.getNotifications(1500)) {
                            String[] change = notification.getParameter().split(",", -1);
                            live.changed(UUID.fromString(change[0]),
                                    change[1].isEmpty() ? null : UUID.fromString(change[1]),
                                    Boolean.parseBoolean(change[2]));
                        }
                    }
                } finally {
                    if (!connection.isClosed()) command.execute("UNLISTEN acs_support_changes");
                }
            } catch (SQLException | DataAccessException failure) {
                if (Thread.currentThread().isInterrupted()) return;
                if (!interruptedConnection) {
                    LOG.warn("Переподключаем уведомления поддержки PostgreSQL", failure);
                    live.reconnectClients();
                }
                interruptedConnection = true;
                try {
                    Thread.sleep(1500);
                } catch (InterruptedException stop) {
                    Thread.currentThread().interrupt();
                }
            }
        }
    }
}
