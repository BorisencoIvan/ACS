package md.acs.builds;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;
import md.acs.accounts.Account.Role;
import md.acs.accounts.AccountSessions;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/builds")
public class BuildController {
    private final BuildService builds;
    private final AccountSessions sessions;

    public BuildController(BuildService builds, AccountSessions sessions) {
        this.builds = builds;
        this.sessions = sessions;
    }

    @GetMapping
    public List<PcBuild> list(HttpServletRequest request) {
        return builds.findForAccount(sessions.requireRole(request, Role.CUSTOMER).id());
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public PcBuild save(@RequestBody SaveBuild input, HttpServletRequest request) {
        return builds.save(sessions.requireRole(request, Role.CUSTOMER).id(), input.name(), input.selection());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable("id") UUID id, HttpServletRequest request) {
        builds.delete(sessions.requireRole(request, Role.CUSTOMER).id(), id);
    }

    public record SaveBuild(String name, Map<String, String> selection) {}
}
