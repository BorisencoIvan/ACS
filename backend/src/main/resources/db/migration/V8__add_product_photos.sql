UPDATE products AS product
SET image_path = '/api/catalog/photos/' || photo.file_name
FROM (VALUES
    ('asus-vivobook-15', 'asus-vivobook-15.png'),
    ('nexus-play', 'nexus-play.png'),
    ('msi-rtx-4060', 'msi-rtx-4060.webp'),
    ('lenovo-loq-15', 'lenovo-loq-15.png'),
    ('amd-ryzen-5-7600', 'amd-ryzen-5-7600.webp'),
    ('kingston-fury-32', 'kingston-fury-32.webp'),
    ('samsung-990-evo', 'samsung-990-evo.png'),
    ('msi-b650', 'msi-b650.webp'),
    ('intel-i5-14400f', 'intel-i5-14400f.webp'),
    ('gigabyte-rtx-4070', 'gigabyte-rtx-4070.png'),
    ('deepcool-pk650d', 'deepcool-pk650d.png'),
    ('nexus-studio', 'nexus-studio.png'),
    ('msi-pro-b760m-p-ddr4', 'msi-pro-b760m-p-ddr4.webp'),
    ('kingston-fury-beast-ddr4-16', 'kingston-fury-beast-ddr4-16.jpg'),
    ('deepcool-pf450', 'deepcool-pf450.jpg')
) AS photo (product_id, file_name)
WHERE product.id = photo.product_id AND product.image_path LIKE '/products/%.svg';
