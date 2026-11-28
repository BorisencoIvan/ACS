package md.acs.orders;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public record ShopOrder(
        long id, String contactName, String phone, DeliveryMethod deliveryMethod, String address,
        Status status, BigDecimal total, OffsetDateTime createdAt, List<Item> items
) {
    public enum DeliveryMethod { PICKUP, DELIVERY }

    public enum Status {
        NEW, IN_PROGRESS, COMPLETED, CANCELLED;

        boolean allows(Status next) {
            return switch (this) {
                case NEW -> next == IN_PROGRESS || next == CANCELLED;
                case IN_PROGRESS -> next == COMPLETED || next == CANCELLED;
                case COMPLETED, CANCELLED -> false;
            };
        }
    }

    public record Item(String productId, String name, BigDecimal unitPrice, int quantity) {}
}
