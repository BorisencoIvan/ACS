ALTER TABLE products
    ADD COLUMN socket VARCHAR(24),
    ADD COLUMN memory_type VARCHAR(10),
    ADD COLUMN psu_watts INTEGER CHECK (psu_watts > 0),
    ADD COLUMN recommended_psu_watts INTEGER CHECK (recommended_psu_watts > 0);

UPDATE products SET socket = 'AM5'
WHERE id = 'amd-ryzen-5-7600' AND category_id = 'cpu' AND name = 'AMD Ryzen 5 7600';

UPDATE products SET socket = 'LGA1700'
WHERE id = 'intel-i5-14400f' AND category_id = 'cpu' AND name = 'Intel Core i5-14400F';

UPDATE products SET socket = 'AM5', memory_type = 'DDR5'
WHERE id = 'msi-b650' AND category_id = 'motherboard' AND name = 'MSI B650 Gaming Plus WiFi';

UPDATE products SET memory_type = 'DDR5'
WHERE id = 'kingston-fury-32' AND category_id = 'ram' AND name = 'Kingston FURY Beast 32 ГБ';

UPDATE products SET recommended_psu_watts = 550
WHERE id = 'msi-rtx-4060' AND category_id = 'gpu' AND name = 'MSI GeForce RTX 4060';

UPDATE products SET recommended_psu_watts = 650
WHERE id = 'gigabyte-rtx-4070' AND category_id = 'gpu' AND name = 'Gigabyte GeForce RTX 4070';

UPDATE products SET psu_watts = 650
WHERE id = 'deepcool-pk650d' AND category_id = 'psu' AND name = 'DeepCool PK650D 650 Вт';

WITH added AS (
    INSERT INTO products (id, category_id, name, brand, price, stock, image_path, tone, short_specs,
        keywords, description, sort_order, socket, memory_type, psu_watts) VALUES
        ('msi-pro-b760m-p-ddr4', 'motherboard', 'MSI PRO B760M-P DDR4', 'MSI', 2490, 5,
         '/products/motherboard.svg', 'blue', 'LGA1700 · DDR4 · Micro-ATX',
         'материнская плата motherboard intel b760 lga1700 ddr4',
         'Материнская плата для сборки на Intel LGA1700 с памятью DDR4. Поддерживает накопители M.2.', 13,
         'LGA1700', 'DDR4', NULL),
        ('kingston-fury-beast-ddr4-16', 'ram', 'Kingston FURY Beast DDR4 16 ГБ', 'Kingston', 890, 8,
         '/products/ram.svg', 'mint', 'DDR4 · 2 × 8 ГБ · 3200 МТ/с',
         'оперативная память озу ram 16gb ddr4 kingston fury',
         'Комплект из двух модулей DDR4 для настольных компьютеров.', 14, NULL, 'DDR4', NULL),
        ('deepcool-pf450', 'psu', 'DeepCool PF450 450 Вт', 'DeepCool', 690, 6,
         '/products/psu.svg', 'sand', '450 Вт · ATX · 80 PLUS Standard',
         'блок питания psu power 450w deepcool pf450',
         'Блок питания для маломощной настольной сборки. Подбирайте мощность по требованиям видеокарты.', 15,
         NULL, NULL, 450)
    ON CONFLICT (id) DO NOTHING
    RETURNING id
)
INSERT INTO product_specs (product_id, label, value, sort_order)
SELECT specs.product_id, specs.label, specs.value, specs.sort_order
FROM (VALUES
    ('msi-pro-b760m-p-ddr4', 'Сокет', 'LGA1700', 1),
    ('msi-pro-b760m-p-ddr4', 'Тип памяти', 'DDR4', 2),
    ('msi-pro-b760m-p-ddr4', 'Форм-фактор', 'Micro-ATX', 3),
    ('kingston-fury-beast-ddr4-16', 'Тип памяти', 'DDR4', 1),
    ('kingston-fury-beast-ddr4-16', 'Объём комплекта', '16 ГБ (2 × 8 ГБ)', 2),
    ('kingston-fury-beast-ddr4-16', 'Скорость', '3200 МТ/с', 3),
    ('deepcool-pf450', 'Мощность', '450 Вт', 1),
    ('deepcool-pf450', 'Форм-фактор', 'ATX', 2)
) AS specs(product_id, label, value, sort_order)
JOIN added ON added.id = specs.product_id;
