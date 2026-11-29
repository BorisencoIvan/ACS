package md.acs.accounts;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Objects;
import java.util.Set;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.session.Session;
import org.springframework.session.SessionRepository;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration(proxyBeanMethods = false)
public class AccountSessions implements WebMvcConfigurer {

    private static final String ACCOUNT = AccountSessions.class.getName() + ".account";
    private static final String CSRF = AccountSessions.class.getName() + ".csrf";
    private static final Set<String> READ_METHODS = Set.of("GET", "HEAD", "OPTIONS");
    private static final SecureRandom RANDOM = new SecureRandom();

    private final AccountService accounts;
    private final SessionRepository<? extends Session> sessions;

    public AccountSessions(AccountService accounts, SessionRepository<? extends Session> sessions) {
        this.accounts = accounts;
        this.sessions = sessions;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
                if (!READ_METHODS.contains(request.getMethod())) {
                    verifyCsrf(request);
                }
                return true;
            }
        }).addPathPatterns("/api/**");
    }

    SessionView view(HttpServletRequest request) {
        Account account = currentAccount(request);
        HttpSession session = request.getSession();
        synchronized (session) {
            String token = (String) session.getAttribute(CSRF);
            if (token == null) {
                token = newToken();
                session.setAttribute(CSRF, token);
            }
            return new SessionView(account, token);
        }
    }

    SessionView signIn(HttpServletRequest request, Account account) {
        HttpSession session = request.getSession();
        request.changeSessionId();
        String token = newToken();
        session.setAttribute(ACCOUNT, account);
        session.setAttribute(CSRF, token);
        return new SessionView(account, token);
    }

    SessionView signOut(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session != null) session.invalidate();
        return view(request);
    }

    public Account requireRole(HttpServletRequest request, Account.Role role) {
        Account account = currentAccount(request);
        requireRole(account, role);
        return account;
    }

    public Account requireSupportAccount(HttpServletRequest request) {
        Account account = currentAccount(request);
        if (account != null && account.role() == Account.Role.MASTER) return account;
        requireRole(account, Account.Role.CUSTOMER);
        return account;
    }

    public Account supportAccountForSession(String sessionId) {
        Session session = sessions.findById(sessionId);
        Account saved = session == null ? null : session.getAttribute(ACCOUNT);
        Account current = saved == null ? null : accounts.find(saved.id()).orElse(null);
        return current != null && (current.role() == Account.Role.CUSTOMER || current.role() == Account.Role.MASTER)
                ? current : null;
    }

    private Account currentAccount(HttpServletRequest request) {
        Account saved = savedAccount(request);
        if (saved == null) return null;
        Account current = accounts.find(saved.id()).orElse(null);
        if (!Objects.equals(saved, current)) request.getSession(false).setAttribute(ACCOUNT, current);
        return current;
    }

    private static Account savedAccount(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        return session == null ? null : (Account) session.getAttribute(ACCOUNT);
    }

    private static void requireRole(Account account, Account.Role role) {
        if (account == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Войдите в аккаунт.");
        }
        if (account.role() != role) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "У вашего аккаунта нет доступа к этому разделу.");
        }
    }

    private static void verifyCsrf(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        String expected = session == null ? null : (String) session.getAttribute(CSRF);
        String provided = request.getHeader("X-ACS-CSRF");
        if (expected == null || provided == null || !MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8), provided.getBytes(StandardCharsets.UTF_8))) {
            var error = new ResponseStatusException(HttpStatus.FORBIDDEN, "Сессия обновилась. Повторите действие.");
            error.getBody().setProperty("code", "SESSION_CHANGED");
            throw error;
        }
    }

    private static String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public record SessionView(Account user, String csrfToken) {}
}
