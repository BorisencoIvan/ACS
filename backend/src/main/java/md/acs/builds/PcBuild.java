package md.acs.builds;

import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;

public record PcBuild(UUID id, String name, OffsetDateTime createdAt, Map<String, Part> parts) {
    public record Part(String productId, String name) {}
}
