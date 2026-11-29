package md.acs.catalog;

import java.lang.management.ManagementFactory;

import jakarta.servlet.http.HttpServletRequest;
import md.acs.accounts.Account.Role;
import md.acs.accounts.AccountSessions;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin")
public class AdminCatalogController {

    private final CatalogRepository catalog;
    private final AccountSessions sessions;
    private final ProductManuals manuals;

    public AdminCatalogController(CatalogRepository catalog, AccountSessions sessions, ProductManuals manuals) {
        this.catalog = catalog;
        this.sessions = sessions;
        this.manuals = manuals;
    }

    @GetMapping("/status")
    public ServerStatus status(HttpServletRequest request) {
        boolean databaseAvailable;
        try {
            sessions.requireRole(request, Role.ADMIN);
            databaseAvailable = true;
        } catch (DataAccessException unavailable) {
            sessions.requireLastKnownRole(request, Role.ADMIN);
            databaseAvailable = false;
        }
        return new ServerStatus(databaseAvailable, ManagementFactory.getRuntimeMXBean().getUptime() / 1000);
    }

    @PostMapping(value = "/products", consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public Product addProduct(@RequestBody ProductInput product, HttpServletRequest request) {
        sessions.requireRole(request, Role.ADMIN);
        return catalog.addProduct(product.validated());
    }

    @PutMapping(value = "/products/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    public Product updateProduct(@PathVariable("id") String id, @RequestBody ProductInput product,
                                 HttpServletRequest request) {
        sessions.requireRole(request, Role.ADMIN);
        return catalog.updateProduct(id, product.validated()).orElseThrow(AdminCatalogController::productNotFound);
    }

    @DeleteMapping("/products/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void deleteProduct(@PathVariable("id") String id, HttpServletRequest request) {
        sessions.requireRole(request, Role.ADMIN);
        manuals.remove(id);
        if (!catalog.deleteProduct(id)) throw productNotFound();
    }

    private static ResponseStatusException productNotFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Товар уже удалён или не существует.");
    }

    public record ServerStatus(boolean databaseAvailable, long uptimeSeconds) {}
}
