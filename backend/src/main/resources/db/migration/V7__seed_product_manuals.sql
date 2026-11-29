INSERT INTO product_manuals (product_id, title, language, file_name, bundled_file, size_bytes)
SELECT p.id, seed.title, seed.language, seed.file_name, seed.file_name, seed.size_bytes
FROM (VALUES
    ('msi-rtx-4060', 'MSI GeForce RTX 4060', 'Краткое руководство по установке видеокарт MSI',
     'Русский и другие', 'msi-graphics-card-quick-guide.pdf', 6064997),
    ('lenovo-loq-15', 'Lenovo LOQ 15', 'Руководство пользователя Lenovo LOQ 15IRX9',
     'Английский', 'lenovo-loq-15irx9.pdf', 5195894),
    ('msi-b650', 'MSI B650 Gaming Plus WiFi', 'Руководство MSI B650 Gaming Plus WiFi',
     'Русский и другие', 'msi-b650-gaming-plus-wifi.pdf', 34183723),
    ('deepcool-pk650d', 'DeepCool PK650D 650 Вт', 'Руководство DeepCool PK650D',
     'Несколько языков', 'deepcool-pk650d.pdf', 3279525)
) AS seed (product_id, product_name, title, language, file_name, size_bytes)
JOIN products p ON p.id = seed.product_id AND p.name = seed.product_name
ON CONFLICT (product_id) DO NOTHING;
