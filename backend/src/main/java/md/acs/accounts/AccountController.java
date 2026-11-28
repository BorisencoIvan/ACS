package md.acs.accounts;

import jakarta.servlet.http.HttpServletRequest;
import md.acs.accounts.AccountSessions.SessionView;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AccountController {

    private final AccountService accounts;
    private final AccountSessions sessions;

    public AccountController(AccountService accounts, AccountSessions sessions) {
        this.accounts = accounts;
        this.sessions = sessions;
    }

    @GetMapping("/session")
    public SessionView session(HttpServletRequest request) {
        return sessions.view(request);
    }

    @PostMapping(value = "/register", consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public SessionView register(@RequestBody Registration registration, HttpServletRequest request) {
        return sessions.signIn(request, accounts.register(registration.name(), registration.email(), registration.password()));
    }

    @PostMapping(value = "/login", consumes = MediaType.APPLICATION_JSON_VALUE)
    public SessionView login(@RequestBody Login login, HttpServletRequest request) {
        return sessions.signIn(request, accounts.logIn(login.email(), login.password()));
    }

    @PostMapping("/logout")
    public SessionView logout(HttpServletRequest request) {
        return sessions.signOut(request);
    }

    public record Registration(String name, String email, String password) {}
    public record Login(String email, String password) {}
}
