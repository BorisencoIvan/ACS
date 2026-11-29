package md.acs.support;

import java.util.List;
import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;
import md.acs.accounts.Account;
import md.acs.accounts.Account.Role;
import md.acs.accounts.AccountSessions;
import md.acs.support.SupportRequests.Conversation;
import md.acs.support.SupportRequests.RequestView;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/support")
public class SupportController {
    private final AccountSessions sessions;
    private final SupportRequests requests;
    private final SupportLive live;

    public SupportController(AccountSessions sessions, SupportRequests requests, SupportLive live) {
        this.sessions = sessions;
        this.requests = requests;
        this.live = live;
    }

    @GetMapping("/requests")
    public List<RequestView> list(HttpServletRequest request) {
        return requests.list(sessions.requireSupportAccount(request));
    }

    @PostMapping(value = "/requests", consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public RequestView create(@RequestBody NewRequest values, HttpServletRequest request) {
        Account customer = sessions.requireRole(request, Role.CUSTOMER);
        RequestView created = requests.create(customer, values.key(), values.subject(), values.body());
        live.changed(created, false);
        return created;
    }

    @GetMapping("/requests/{id}")
    public Conversation get(@PathVariable("id") UUID id, HttpServletRequest request) {
        return requests.conversation(id, sessions.requireSupportAccount(request));
    }

    @PostMapping("/requests/{id}/claim")
    public RequestView claim(@PathVariable("id") UUID id, HttpServletRequest request) {
        RequestView claimed = requests.claim(id, sessions.requireRole(request, Role.MASTER));
        live.changed(claimed, true);
        return claimed;
    }

    @PostMapping(value = "/requests/{id}/messages", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public RequestView send(@PathVariable("id") UUID id, @RequestParam("key") UUID key,
                            @RequestParam(name = "body", defaultValue = "") String body,
                            @RequestParam(name = "file", required = false) MultipartFile file,
                            HttpServletRequest request) {
        RequestView updated = requests.send(id, sessions.requireSupportAccount(request), key, body, file);
        live.changed(updated, false);
        return updated;
    }

    @GetMapping("/requests/{id}/attachments/{attachmentId}")
    public ResponseEntity<Resource> attachment(@PathVariable("id") UUID id,
                                               @PathVariable("attachmentId") UUID attachmentId,
                                               @RequestParam(name = "preview", defaultValue = "false") boolean preview,
                                               HttpServletRequest request) {
        return requests.attachment(id, attachmentId, sessions.requireSupportAccount(request), preview);
    }

    @PostMapping("/live-ticket")
    public LiveTicket liveTicket(HttpServletRequest request) {
        Account account = sessions.requireSupportAccount(request);
        return new LiveTicket(live.issue(account, request.getSession(false)), request.getLocalPort());
    }

    public record NewRequest(UUID key, String subject, String body) {}
    public record LiveTicket(UUID token, int localPort) {}
}
