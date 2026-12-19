package md.acs.catalog;

import java.util.List;

import org.springframework.core.io.ClassPathResource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class CatalogController {

    private final CatalogRepository repository;
    private final boolean hasWebsite = new ClassPathResource("static/index.html").exists();

    public CatalogController(CatalogRepository repository) {
        this.repository = repository;
    }

    @GetMapping("/catalog")
    public Catalog getCatalog() {
        return new Catalog(repository.findGroups(), repository.findCategories(), repository.findProducts());
    }

    @GetMapping("/catalog/health")
    @CrossOrigin(exposedHeaders = "X-ACS-Service")
    public ResponseEntity<Void> checkCatalog() {
        repository.checkDatabase();
        return ResponseEntity.noContent().header("X-ACS-Service", hasWebsite ? "web" : "api").build();
    }

    @GetMapping("/products")
    public List<Product> getProducts() {
        return repository.findProducts();
    }

    @GetMapping("/products/{id}")
    public ResponseEntity<Product> getProduct(@PathVariable("id") String id) {
        return ResponseEntity.of(repository.findProduct(id));
    }
}
