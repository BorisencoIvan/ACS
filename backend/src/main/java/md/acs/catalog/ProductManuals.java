package md.acs.catalog;

import java.util.Optional;
import java.util.UUID;

import md.acs.files.FileStorage;
import md.acs.files.FileStorage.Folder;
import md.acs.files.FileStorage.StoredFile;
import org.springframework.core.io.ClassPathResource;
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
public class ProductManuals {
    private final JdbcTemplate jdbc;
    private final FileStorage storage;

    public ProductManuals(JdbcTemplate jdbc, FileStorage storage) {
        this.jdbc = jdbc;
        this.storage = storage;
    }

    public Optional<ManualView> view(String productId) {
        return find(productId).map(Manual::view);
    }

    public ResponseEntity<Resource> file(String productId, boolean download) {
        Manual manual = find(productId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "У этого товара нет руководства."));
        Resource resource = manual.fileId() == null
                ? new ClassPathResource("manuals/" + manual.bundledFile())
                : storage.resource(Folder.MANUALS, manual.fileId());
        ManualView view = manual.view();
        return FileStorage.response(resource, view.fileName(), view.size(), MediaType.APPLICATION_PDF, !download);
    }

    @Transactional
    public ManualView replace(String productId, String title, String language, MultipartFile file) {
        String validTitle = requiredText(title, 120, "Введите название руководства длиной до 120 символов.");
        String validLanguage = requiredText(language, 40, "Укажите язык руководства длиной до 40 символов.");
        lockProduct(productId);
        Optional<Manual> previous = find(productId);
        StoredFile stored = storage.save(Folder.MANUALS, file);
        jdbc.update("""
                INSERT INTO product_manuals (product_id, title, language, file_name, file_id, size_bytes)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT (product_id) DO UPDATE SET
                    title = excluded.title, language = excluded.language, file_name = excluded.file_name,
                    file_id = excluded.file_id, size_bytes = excluded.size_bytes, bundled_file = NULL
                """, productId, validTitle, validLanguage, stored.name(), stored.id(), stored.size());
        previous.map(Manual::fileId).ifPresent(id -> storage.deleteAfterCommit(Folder.MANUALS, id));
        return new ManualView(validTitle, validLanguage, stored.name(), stored.size());
    }

    @Transactional
    public void remove(String productId) {
        lockProduct(productId);
        jdbc.query("""
                DELETE FROM product_manuals WHERE product_id = ? RETURNING file_id
                """, (row, index) -> row.getObject("file_id", UUID.class), productId)
                .forEach(id -> {
                    if (id != null) storage.deleteAfterCommit(Folder.MANUALS, id);
                });
    }

    private Optional<Manual> find(String productId) {
        return jdbc.query("""
                SELECT title, language, file_name, file_id, bundled_file, size_bytes
                FROM product_manuals WHERE product_id = ?
                """, (row, index) -> new Manual(
                new ManualView(row.getString("title"), row.getString("language"),
                        row.getString("file_name"), row.getLong("size_bytes")),
                row.getObject("file_id", UUID.class), row.getString("bundled_file")), productId)
                .stream().findFirst();
    }

    private void lockProduct(String id) {
        if (jdbc.queryForList("SELECT id FROM products WHERE id = ? FOR UPDATE", String.class, id).isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Товар уже удалён или не существует.");
        }
    }

    private static String requiredText(String value, int limit, String error) {
        String text = value == null ? "" : value.strip();
        if (text.isEmpty() || text.length() > limit || text.codePoints().anyMatch(Character::isISOControl)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, error);
        }
        return text;
    }

    private record Manual(ManualView view, UUID fileId, String bundledFile) {}

    public record ManualView(String title, String language, String fileName, long size) {}
}
