package md.acs.catalog;

import java.time.Duration;
import java.util.regex.Pattern;

import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ProductPhotos {
    private static final String URL_PREFIX = "/api/catalog/photos/";
    private static final Pattern FILE_NAME = Pattern.compile("[a-z0-9-]+\\.(png|jpg|webp)");
    private static final MediaType WEBP = MediaType.parseMediaType("image/webp");

    static boolean isPhoto(String path) {
        return path != null && path.startsWith(URL_PREFIX)
                && FILE_NAME.matcher(path.substring(URL_PREFIX.length())).matches();
    }

    static boolean exists(String path) {
        return isPhoto(path) && photo(path.substring(URL_PREFIX.length())).isReadable();
    }

    @GetMapping(URL_PREFIX + "{fileName}")
    public ResponseEntity<Resource> get(@PathVariable("fileName") String fileName) {
        if (!FILE_NAME.matcher(fileName).matches()) return ResponseEntity.notFound().build();
        Resource resource = photo(fileName);
        if (!resource.isReadable()) return ResponseEntity.notFound().build();
        MediaType type = fileName.endsWith(".png") ? MediaType.IMAGE_PNG
                : fileName.endsWith(".jpg") ? MediaType.IMAGE_JPEG : WEBP;
        return ResponseEntity.ok().contentType(type)
                .cacheControl(CacheControl.maxAge(Duration.ofHours(6)).cachePublic())
                .header("X-Content-Type-Options", "nosniff").body(resource);
    }

    private static Resource photo(String fileName) {
        return new ClassPathResource("product-photos/" + fileName);
    }
}
