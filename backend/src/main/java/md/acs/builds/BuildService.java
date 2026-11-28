package md.acs.builds;

import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class BuildService {
    private static final Set<String> SLOTS = Set.of("cpu", "motherboard", "ram", "gpu", "ssd", "psu");

    private final JdbcTemplate jdbc;

    public BuildService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<PcBuild> findForAccount(UUID accountId) {
        return jdbc.query("""
                SELECT b.id, b.name, b.created_at, p.slot, p.product_id, p.product_name
                FROM pc_builds b
                JOIN pc_build_parts p ON p.build_id = b.id
                WHERE b.account_id = ?
                ORDER BY b.created_at DESC, b.id, p.slot
                """, rows -> {
            Map<UUID, PcBuild> builds = new LinkedHashMap<>();
            while (rows.next()) {
                UUID id = rows.getObject("id", UUID.class);
                PcBuild build = builds.get(id);
                if (build == null) {
                    build = new PcBuild(id, rows.getString("name"),
                            rows.getObject("created_at", OffsetDateTime.class), new LinkedHashMap<>());
                    builds.put(id, build);
                }
                build.parts().put(rows.getString("slot"),
                        new PcBuild.Part(rows.getString("product_id"), rows.getString("product_name")));
            }
            return List.copyOf(builds.values());
        }, accountId);
    }

    @Transactional
    public PcBuild save(UUID accountId, String name, Map<String, String> selection) {
        String title = name == null ? "" : name.strip();
        if (title.isEmpty() || title.length() > 80 || title.codePoints().anyMatch(Character::isISOControl)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Введите название сборки длиной до 80 символов.");
        }
        if (selection == null || selection.isEmpty() || !SLOTS.containsAll(selection.keySet())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Выберите комплектующие для сборки.");
        }
        for (String productId : selection.values()) {
            if (productId == null || productId.isBlank() || productId.length() > 150 || productId.indexOf('\0') >= 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Проверьте выбранные комплектующие.");
            }
        }

        Map<String, PcBuild.Part> parts = new LinkedHashMap<>();
        for (var entry : selection.entrySet().stream().sorted(Map.Entry.comparingByValue()).toList()) {
            String productId = entry.getValue();
            String productName = jdbc.query("""
                    SELECT name FROM products WHERE id = ? AND category_id = ? FOR SHARE
                    """, (row, index) -> row.getString("name"), productId, entry.getKey()).stream()
                    .findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT,
                            "Одно из комплектующих больше недоступно в выбранной категории."));
            parts.put(entry.getKey(), new PcBuild.Part(productId, productName));
        }

        UUID buildId = UUID.randomUUID();
        OffsetDateTime createdAt = jdbc.queryForObject("""
                INSERT INTO pc_builds (id, account_id, name) VALUES (?, ?, ?) RETURNING created_at
                """, OffsetDateTime.class, buildId, accountId, title);
        parts.forEach((slot, part) -> jdbc.update("""
                INSERT INTO pc_build_parts (build_id, slot, product_id, product_name) VALUES (?, ?, ?, ?)
                """, buildId, slot, part.productId(), part.name()));
        return new PcBuild(buildId, title, createdAt, parts);
    }

    public void delete(UUID accountId, UUID buildId) {
        int removed = jdbc.update("DELETE FROM pc_builds WHERE id = ? AND account_id = ?", buildId, accountId);
        if (removed == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Сборка не найдена.");
    }
}
