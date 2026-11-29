package md.acs.support;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import md.acs.accounts.Account;
import md.acs.accounts.Account.Role;
import md.acs.files.FileStorage;
import md.acs.files.FileStorage.Folder;
import md.acs.files.FileStorage.StoredFile;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SupportRequests {
    private static final String REQUESTS = """
            SELECT r.id, r.subject, r.customer_id, c.name AS customer_name, r.master_id,
                   m.name AS master_name, r.updated_at
            FROM support_requests r
            JOIN accounts c ON c.id = r.customer_id
            LEFT JOIN accounts m ON m.id = r.master_id
            """;

    private final JdbcTemplate jdbc;
    private final FileStorage storage;

    public SupportRequests(JdbcTemplate jdbc, FileStorage storage) {
        this.jdbc = jdbc;
        this.storage = storage;
    }

    public List<RequestView> list(Account account) {
        String filter = account.role() == Role.MASTER
                ? "WHERE r.master_id = ? OR r.master_id IS NULL"
                : "WHERE r.customer_id = ?";
        return jdbc.query(REQUESTS + filter + " ORDER BY r.updated_at DESC, r.id",
                SupportRequests::readRequest, account.id());
    }

    public Conversation conversation(UUID id, Account account) {
        RequestView request = requireParticipant(find(id, false), account);
        List<Message> messages = jdbc.query("""
                SELECT m.id, m.author_id, m.body, m.sent_at, p.name AS author_name,
                       a.id AS attachment_id, a.file_name, a.media_type, a.size_bytes
                FROM support_messages m
                JOIN accounts p ON p.id = m.author_id
                LEFT JOIN support_attachments a ON a.message_id = m.id
                WHERE m.request_id = ?
                ORDER BY m.id
                """, (row, index) -> new Message(row.getLong("id"), row.getObject("author_id", UUID.class),
                row.getString("author_name"), row.getString("body"), row.getObject("sent_at", OffsetDateTime.class),
                readAttachment(row)), id);
        return new Conversation(request, messages);
    }

    @Transactional
    public RequestView create(Account customer, UUID key, String subject, String body) {
        requireKey(key);
        String topic = subject == null ? "" : subject.strip();
        if (topic.isEmpty() || topic.length() > 120 || topic.codePoints().anyMatch(Character::isISOControl)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Введите тему длиной до 120 символов.");
        }
        String message = messageText(body, false);
        UUID id = UUID.randomUUID();
        int inserted = jdbc.update("""
                INSERT INTO support_requests (id, customer_id, creation_key, subject)
                VALUES (?, ?, ?, ?)
                ON CONFLICT (customer_id, creation_key) DO NOTHING
                """, id, customer.id(), key, topic);
        if (inserted == 0) {
            return jdbc.query(REQUESTS + "WHERE r.customer_id = ? AND r.creation_key = ?",
                    SupportRequests::readRequest, customer.id(), key).getFirst();
        }
        insertMessage(id, customer.id(), key, message, null);
        return find(id, false);
    }

    @Transactional
    public RequestView claim(UUID id, Account master) {
        RequestView request = find(id, true);
        if (master.id().equals(request.masterId())) return request;
        if (request.masterId() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Обращение уже взял другой мастер.");
        }
        jdbc.update("UPDATE support_requests SET master_id = ?, updated_at = clock_timestamp() WHERE id = ?",
                master.id(), id);
        return find(id, false);
    }

    @Transactional
    public RequestView send(UUID id, Account account, UUID key, String body, MultipartFile file) {
        requireKey(key);
        RequestView request = requireParticipant(find(id, true), account);
        String message = messageText(body, file != null && !file.isEmpty());
        return insertMessage(id, account.id(), key, message, file) ? find(id, false) : request;
    }

    public ResponseEntity<Resource> attachment(UUID requestId, UUID attachmentId, Account account, boolean preview) {
        requireParticipant(find(requestId, false), account);
        Attachment attachment = jdbc.query("""
                SELECT a.id AS attachment_id, a.file_name, a.media_type, a.size_bytes
                FROM support_attachments a JOIN support_messages m ON m.id = a.message_id
                WHERE m.request_id = ? AND a.id = ?
                """, (row, index) -> readAttachment(row), requestId, attachmentId).stream().findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Вложение не найдено."));
        boolean showImage = preview && attachment.mediaType().startsWith("image/");
        MediaType type = showImage ? MediaType.parseMediaType(attachment.mediaType()) : MediaType.APPLICATION_OCTET_STREAM;
        return FileStorage.response(storage.resource(Folder.SUPPORT, attachment.id()),
                attachment.fileName(), attachment.size(), type, showImage);
    }

    private RequestView find(UUID id, boolean lock) {
        String condition = lock ? "WHERE r.id = ? FOR UPDATE OF r" : "WHERE r.id = ?";
        return jdbc.query(REQUESTS + condition, SupportRequests::readRequest, id).stream()
                .findFirst().orElseThrow(SupportRequests::unavailable);
    }

    private boolean insertMessage(UUID requestId, UUID author, UUID key, String body, MultipartFile file) {
        List<Long> ids = jdbc.query("""
                INSERT INTO support_messages (request_id, author_id, message_key, body)
                VALUES (?, ?, ?, ?)
                ON CONFLICT (request_id, author_id, message_key) DO NOTHING
                RETURNING id
                """, (row, index) -> row.getLong("id"), requestId, author, key, body);
        if (ids.isEmpty()) return false;

        if (file != null) {
            StoredFile stored = storage.save(Folder.SUPPORT, file);
            jdbc.update("""
                    INSERT INTO support_attachments (id, message_id, file_name, media_type, size_bytes)
                    VALUES (?, ?, ?, ?, ?)
                    """, stored.id(), ids.getFirst(), stored.name(), stored.mediaType(), stored.size());
        }
        jdbc.update("UPDATE support_requests SET updated_at = clock_timestamp() WHERE id = ?", requestId);
        return true;
    }

    private static RequestView requireParticipant(RequestView request, Account account) {
        UUID participant = account.role() == Role.MASTER ? request.masterId() : request.customerId();
        if (!account.id().equals(participant)) throw unavailable();
        return request;
    }

    private static ResponseStatusException unavailable() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Обращение недоступно.");
    }

    private static void requireKey(UUID key) {
        if (key == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Повторите отправку.");
    }

    private static String messageText(String input, boolean hasFile) {
        String text = input == null ? "" : input.strip();
        if (text.isEmpty() && !hasFile) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Напишите сообщение.");
        }
        if (text.length() > 4000 || text.indexOf('\0') >= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Проверьте сообщение длиной до 4000 символов.");
        }
        return text;
    }

    private static RequestView readRequest(ResultSet row, int index) throws SQLException {
        return new RequestView(row.getObject("id", UUID.class), row.getString("subject"),
                row.getObject("customer_id", UUID.class), row.getString("customer_name"),
                row.getObject("master_id", UUID.class), row.getString("master_name"),
                row.getObject("updated_at", OffsetDateTime.class));
    }

    private static Attachment readAttachment(ResultSet row) throws SQLException {
        UUID id = row.getObject("attachment_id", UUID.class);
        return id == null ? null : new Attachment(id, row.getString("file_name"),
                row.getString("media_type"), row.getLong("size_bytes"));
    }

    public record RequestView(UUID id, String subject, UUID customerId, String customerName,
                              UUID masterId, String masterName, OffsetDateTime updatedAt) {}
    public record Conversation(RequestView request, List<Message> messages) {}
    public record Message(long id, UUID authorId, String authorName, String body, OffsetDateTime sentAt,
                          Attachment attachment) {}
    public record Attachment(UUID id, String fileName, String mediaType, long size) {}
}
