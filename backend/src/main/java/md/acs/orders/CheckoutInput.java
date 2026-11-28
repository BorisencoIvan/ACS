package md.acs.orders;

import java.math.BigDecimal;
import java.util.List;
import java.util.NavigableMap;
import java.util.TreeMap;
import java.util.UUID;

import md.acs.orders.ShopOrder.DeliveryMethod;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public record CheckoutInput(UUID checkoutKey, String contactName, String phone, DeliveryMethod deliveryMethod,
                            String address, List<Line> items) {
    private static final BigDecimal MAX_PRICE = new BigDecimal("9999999999.99");

    Validated validated() {
        if (checkoutKey == null || items == null || items.isEmpty()) {
            throw invalid("Добавьте товары в корзину перед оформлением.");
        }
        String name = requiredText(contactName, 80, "Укажите имя получателя.");
        String contactPhone = requiredText(phone, 30, "Укажите номер телефона.");
        long digits = contactPhone.chars().filter(c -> c >= '0' && c <= '9').count();
        if (digits < 7 || digits > 15 || !contactPhone.matches("\\+?[0-9() -]+")) {
            throw invalid("Проверьте номер телефона. Нужно от 7 до 15 цифр.");
        }
        if (deliveryMethod == null) throw invalid("Выберите способ получения.");
        String recipientAddress = deliveryMethod == DeliveryMethod.DELIVERY
                ? requiredText(address, 240, "Укажите адрес доставки.") : "";

        NavigableMap<String, Selection> lines = new TreeMap<>();
        for (Line line : items) {
            if (line == null) throw invalid("Проверьте список товаров.");
            String productId = requiredText(line.productId(), 150, "Проверьте список товаров.");
            BigDecimal price = line.unitPrice();
            if (price == null || price.signum() < 0 || price.compareTo(MAX_PRICE) > 0
                    || price.stripTrailingZeros().scale() > 2) {
                throw invalid("Проверьте цену товара.");
            }
            int quantity = wholeQuantity(line.quantity());
            if (lines.putIfAbsent(productId, new Selection(quantity, price.stripTrailingZeros().setScale(2))) != null) {
                throw invalid("Каждый товар должен быть указан одной строкой.");
            }
        }
        return new Validated(checkoutKey, name, contactPhone, deliveryMethod, recipientAddress, lines);
    }

    private static int wholeQuantity(BigDecimal quantity) {
        if (quantity == null) throw invalid("Укажите целое количество для каждого товара.");
        try {
            int integer = quantity.intValueExact();
            if (integer > 0) return integer;
        } catch (ArithmeticException ignored) {
            // Дробные значения и значения вне диапазона INTEGER недопустимы.
        }
        throw invalid("Укажите целое положительное количество для каждого товара.");
    }

    private static String requiredText(String value, int length, String message) {
        String normalized = value == null ? "" : value.strip();
        if (normalized.isEmpty() || normalized.length() > length
                || normalized.codePoints().anyMatch(Character::isISOControl)) {
            throw invalid(message);
        }
        return normalized;
    }

    private static ResponseStatusException invalid(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    public record Line(String productId, BigDecimal quantity, BigDecimal unitPrice) {}
    record Selection(int quantity, BigDecimal unitPrice) {}
    record Validated(UUID checkoutKey, String contactName, String phone, DeliveryMethod deliveryMethod,
                     String address, NavigableMap<String, Selection> items) {}
}
