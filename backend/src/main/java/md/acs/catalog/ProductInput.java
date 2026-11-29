package md.acs.catalog;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public record ProductInput(
        String name, String brand, String category, BigDecimal price, BigDecimal stock,
        String image, String tone, String label, String shortSpecs, String keywords,
        String description, List<Spec> specs, CompatibilityInput compatibility, BigDecimal expectedStock
) {
    private static final BigDecimal MAX_PRICE = new BigDecimal("9999999999.99");
    private static final BigDecimal MAX_STOCK = BigDecimal.valueOf(Integer.MAX_VALUE);
    private static final Pattern IMAGE = Pattern.compile(
            "/products/(laptop|desktop|gpu|cpu|ram|ssd|motherboard|psu)\\.svg");
    private static final Set<String> TONES = Set.of("mint", "blue", "sand", "lavender");

    ProductInput validated() {
        if (price == null || price.signum() < 0 || price.compareTo(MAX_PRICE) > 0
                || price.stripTrailingZeros().scale() > 2) {
            throw invalid("Укажите неотрицательную цену с максимум двумя знаками после запятой.");
        }
        if (!validStock(stock) || (expectedStock != null && !validStock(expectedStock))) {
            throw invalid("Укажите остаток целым неотрицательным числом.");
        }
        if (image == null || (!IMAGE.matcher(image).matches() && !ProductPhotos.exists(image))
                || tone == null || !TONES.contains(tone)) {
            throw invalid("Выберите изображение и фон карточки.");
        }

        String categoryId = required(category, 60, "Категория");
        return new ProductInput(required(name, 160, "Название"), required(brand, 80, "Бренд"),
                categoryId, price.stripTrailingZeros().setScale(2), stock,
                image, tone, text(label, 60, "Метка"),
                required(shortSpecs, 300, "Краткие характеристики"), text(keywords, 600, "Поисковые слова"),
                required(description, 4000, "Описание"), validatedSpecs(), validatedCompatibility(categoryId), expectedStock);
    }

    private static boolean validStock(BigDecimal value) {
        return value != null && value.signum() >= 0 && value.compareTo(MAX_STOCK) <= 0
                && value.stripTrailingZeros().scale() <= 0;
    }

    private CompatibilityInput validatedCompatibility(String categoryId) {
        if (compatibility == null) return null;

        return switch (categoryId) {
            case "cpu" -> new CompatibilityInput(socket(compatibility.socket()), null, null, null);
            case "motherboard" -> new CompatibilityInput(
                    socket(compatibility.socket()), memoryType(compatibility.memoryType()), null, null);
            case "ram" -> new CompatibilityInput(null, memoryType(compatibility.memoryType()), null, null);
            case "psu" -> new CompatibilityInput(null, null, watts(compatibility.psuWatts()), null);
            case "gpu" -> new CompatibilityInput(null, null, null, watts(compatibility.recommendedPsuWatts()));
            default -> new CompatibilityInput(null, null, null, null);
        };
    }

    private static String socket(String value) {
        if (value == null || value.isBlank()) return null;
        String normalized = value.strip().toUpperCase(Locale.ROOT).replace(" ", "");
        if (!normalized.matches("[A-Z0-9][A-Z0-9-]{1,23}")) {
            throw invalid("Введите сокет, например AM5 или LGA1700.");
        }
        return normalized;
    }

    private static String memoryType(String value) {
        if (value == null || value.isBlank()) return null;
        String normalized = value.strip().toUpperCase(Locale.ROOT);
        if (!normalized.matches("DDR[345]")) {
            throw invalid("Выберите тип памяти DDR3, DDR4 или DDR5.");
        }
        return normalized;
    }

    private static BigDecimal watts(BigDecimal value) {
        if (value != null && (!validStock(value) || value.signum() == 0)) {
            throw invalid("Укажите мощность блока питания целым положительным числом.");
        }
        return value;
    }

    private List<Spec> validatedSpecs() {
        if (specs == null) return List.of();
        if (specs.size() > 40) throw invalid("Добавьте до 40 характеристик.");

        List<Spec> result = new ArrayList<>();
        Set<String> usedLabels = new HashSet<>();
        for (Spec spec : specs) {
            if (spec == null) throw invalid("Заполните название и значение характеристики.");
            String specLabel = required(spec.label(), 120, "Название характеристики");
            String value = required(spec.value(), 300, "Значение характеристики");
            if (!usedLabels.add(specLabel.toLowerCase(Locale.ROOT))) {
                throw invalid("Названия характеристик должны различаться.");
            }
            result.add(new Spec(specLabel, value));
        }
        return result;
    }

    private static String required(String value, int max, String field) {
        String cleaned = text(value, max, field);
        if (cleaned.isEmpty()) throw invalid("Заполните поле «" + field + "».");
        return cleaned;
    }

    private static String text(String value, int max, String field) {
        String cleaned = value == null ? "" : value.strip();
        if (cleaned.length() > max || cleaned.indexOf('\0') >= 0) {
            throw invalid("Проверьте поле «" + field + "». Максимум " + max + " символов.");
        }
        return cleaned;
    }

    private static ResponseStatusException invalid(String detail) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, detail);
    }

    public record Spec(String label, String value) {}
    public record CompatibilityInput(String socket, String memoryType, BigDecimal psuWatts, BigDecimal recommendedPsuWatts) {}
}
