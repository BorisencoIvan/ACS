package md.acs.orders;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import md.acs.orders.CheckoutInput.Selection;
import md.acs.orders.ShopOrder.DeliveryMethod;
import md.acs.orders.ShopOrder.Item;
import md.acs.orders.ShopOrder.Status;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class OrderService {
    private static final String ORDER_QUERY = """
            SELECT o.id, o.contact_name, o.phone, o.delivery_method, o.address, o.status, o.total, o.created_at,
                   i.position, i.product_id, i.product_name, i.unit_price, i.quantity
            FROM orders o LEFT JOIN order_items i ON i.order_id = o.id
            """;
    private static final String ORDER_SORT = "\nORDER BY o.created_at DESC, o.id DESC, i.position";

    private final JdbcTemplate jdbc;

    public OrderService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<ShopOrder> findForAccount(UUID accountId) {
        return findOrders("WHERE o.account_id = ?", accountId);
    }

    public List<ShopOrder> findAll() {
        return findOrders("");
    }

    @Transactional
    public ShopOrder create(UUID accountId, CheckoutInput input) {
        var checkout = input.validated();
        // Повторные запросы одного аккаунта сначала проверяют уже оформленный заказ.
        boolean customer = !jdbc.query("""
                SELECT id FROM accounts WHERE id = ? AND role = 'CUSTOMER' FOR NO KEY UPDATE
                """, (row, index) -> row.getObject("id", UUID.class), accountId).isEmpty();
        if (!customer) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Заказать может покупатель.");
        var existing = findOrders("WHERE o.account_id = ? AND o.checkout_key = ?", accountId, checkout.checkoutKey());
        if (!existing.isEmpty()) return existing.getFirst();

        List<Item> items = new ArrayList<>();
        BigDecimal total = BigDecimal.ZERO;
        // Сортировка по идентификатору одинакова при оформлении и возврате остатков.
        for (var entry : checkout.items().entrySet()) {
            String productId = entry.getKey();
            Selection requested = entry.getValue();
            StockProduct product = lockProduct(productId)
                    .orElseThrow(() -> cartConflict("Один из товаров снят с продажи. Проверьте корзину."));
            if (product.stock() < requested.quantity()) {
                throw cartConflict("Доступный остаток «" + product.name() + "» — " + product.stock() + " шт.");
            }
            if (product.price().compareTo(requested.unitPrice()) != 0) {
                throw cartConflict("Цена «" + product.name() + "» изменилась. Проверьте итог в корзине.");
            }
            items.add(new Item(productId, product.name(), product.price(), requested.quantity()));
            total = total.add(product.price().multiply(BigDecimal.valueOf(requested.quantity())));
        }

        long orderId = jdbc.queryForObject("""
                INSERT INTO orders (account_id, checkout_key, contact_name, phone, delivery_method, address, total)
                VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id
                """, Long.class, accountId, checkout.checkoutKey(), checkout.contactName(), checkout.phone(),
                checkout.deliveryMethod().name(), checkout.address(), total);
        for (int position = 0; position < items.size(); position++) {
            Item item = items.get(position);
            jdbc.update("""
                    INSERT INTO order_items (order_id, position, product_id, product_name, unit_price, quantity)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """, orderId, position, item.productId(), item.name(), item.unitPrice(), item.quantity());
            jdbc.update("UPDATE products SET stock = stock - ? WHERE id = ?", item.quantity(), item.productId());
        }
        return findOrders("WHERE o.id = ?", orderId).getFirst();
    }

    @Transactional
    public ShopOrder changeStatus(long orderId, Status next) {
        if (next == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Выберите статус заказа.");
        Status current = jdbc.query("SELECT status FROM orders WHERE id = ? FOR NO KEY UPDATE",
                (row, index) -> Status.valueOf(row.getString("status")), orderId).stream().findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Заказ не найден."));
        if (current == next) return findOrders("WHERE o.id = ?", orderId).getFirst();
        if (!current.allows(next)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Этот переход для заказа недоступен.");
        }
        if (next == Status.CANCELLED) {
            restoreStock(findOrders("WHERE o.id = ?", orderId).getFirst().items());
        }
        jdbc.update("UPDATE orders SET status = ? WHERE id = ?", next.name(), orderId);
        return findOrders("WHERE o.id = ?", orderId).getFirst();
    }

    private void restoreStock(List<Item> items) {
        for (Item item : items.stream().filter(line -> line.productId() != null)
                .sorted(Comparator.comparing(Item::productId)).toList()) {
            Optional<StockProduct> current = lockProduct(item.productId());
            if (current.isEmpty()) continue;
            if (current.get().stock() > Integer.MAX_VALUE - item.quantity()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "Слишком большой остаток «" + item.name() + "». Проверьте его перед отменой.");
            }
            jdbc.update("UPDATE products SET stock = stock + ? WHERE id = ?", item.quantity(), item.productId());
        }
    }

    private Optional<StockProduct> lockProduct(String id) {
        return jdbc.query("""
                SELECT name, price, stock FROM products WHERE id = ? FOR NO KEY UPDATE
                """, (row, index) -> new StockProduct(row.getString("name"), row.getBigDecimal("price"),
                row.getInt("stock")), id).stream().findFirst();
    }

    private List<ShopOrder> findOrders(String filter, Object... arguments) {
        return jdbc.query(ORDER_QUERY + filter + ORDER_SORT, rows -> {
            Map<Long, ShopOrder> orders = new LinkedHashMap<>();
            while (rows.next()) {
                long id = rows.getLong("id");
                ShopOrder order = orders.get(id);
                if (order == null) {
                    order = new ShopOrder(id, rows.getString("contact_name"), rows.getString("phone"),
                            DeliveryMethod.valueOf(rows.getString("delivery_method")), rows.getString("address"),
                            Status.valueOf(rows.getString("status")), rows.getBigDecimal("total"),
                            rows.getObject("created_at", OffsetDateTime.class), new ArrayList<>());
                    orders.put(id, order);
                }
                if (rows.getObject("position") != null) {
                    order.items().add(new Item(rows.getString("product_id"), rows.getString("product_name"),
                            rows.getBigDecimal("unit_price"), rows.getInt("quantity")));
                }
            }
            return List.copyOf(orders.values());
        }, arguments);
    }

    private static ResponseStatusException cartConflict(String message) {
        var error = new ResponseStatusException(HttpStatus.CONFLICT, message);
        error.getBody().setProperty("code", "CART_CHANGED");
        return error;
    }

    private record StockProduct(String name, BigDecimal price, int stock) {}
}
