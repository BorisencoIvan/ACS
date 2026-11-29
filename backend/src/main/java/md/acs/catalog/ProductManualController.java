package md.acs.catalog;

import jakarta.servlet.http.HttpServletRequest;
import md.acs.accounts.Account.Role;
import md.acs.accounts.AccountSessions;
import md.acs.catalog.ProductManuals.ManualView;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api")
public class ProductManualController {
    private final ProductManuals manuals;
    private final AccountSessions sessions;

    public ProductManualController(ProductManuals manuals, AccountSessions sessions) {
        this.manuals = manuals;
        this.sessions = sessions;
    }

    @GetMapping("/products/{id}/manual")
    public ResponseEntity<ManualView> get(@PathVariable("id") String id) {
        return manuals.view(id).map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
    }

    @GetMapping("/products/{id}/manual/file")
    public ResponseEntity<Resource> file(@PathVariable("id") String id,
                                         @RequestParam(name = "download", defaultValue = "false") boolean download) {
        return manuals.file(id, download);
    }

    @PostMapping(value = "/admin/products/{id}/manual", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ManualView replace(@PathVariable("id") String id, @RequestParam("title") String title,
                              @RequestParam("language") String language, @RequestParam("file") MultipartFile file,
                              HttpServletRequest request) {
        sessions.requireRole(request, Role.ADMIN);
        return manuals.replace(id, title, language, file);
    }

    @DeleteMapping("/admin/products/{id}/manual")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@PathVariable("id") String id, HttpServletRequest request) {
        sessions.requireRole(request, Role.ADMIN);
        manuals.remove(id);
    }
}
