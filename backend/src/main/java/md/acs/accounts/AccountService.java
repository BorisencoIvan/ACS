package md.acs.accounts;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AccountService {

    private static final Pattern EMAIL = Pattern.compile("[a-z0-9.!#$%&'*+/=?^_\u0060{|}~-]+@[a-z0-9-]+(?:\\.[a-z0-9-]+)+");
    private static final int MIN_PASSWORD_LENGTH = 15;
    private static final int MAX_PASSWORD_LENGTH = 128;

    private final JdbcTemplate jdbc;
    private final String dummyHash = PasswordHashes.encode("dummy password for missing accounts");

    public AccountService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    Account register(String name, String email, String password) {
        String normalizedName = name == null ? "" : name.strip();
        if (normalizedName.isEmpty() || normalizedName.length() > 80
                || normalizedName.codePoints().anyMatch(Character::isISOControl)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Введите имя длиной до 80 символов.");
        }
        String normalizedEmail = normalizeEmail(email);
        int passwordLength = password == null ? 0 : password.codePointCount(0, password.length());
        if (passwordLength < MIN_PASSWORD_LENGTH || passwordLength > MAX_PASSWORD_LENGTH) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Введите пароль от 15 до 128 символов.");
        }

        UUID id = UUID.randomUUID();
        int inserted = jdbc.update("""
                INSERT INTO accounts (id, email, name, password_hash)
                VALUES (?, ?, ?, ?)
                ON CONFLICT (email) DO NOTHING
                """, id, normalizedEmail, normalizedName, PasswordHashes.encode(password));
        if (inserted == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Аккаунт с этой почтой уже существует.");
        }
        return new Account(id, normalizedEmail, normalizedName, Account.Role.CUSTOMER);
    }

    Account logIn(String email, String password) {
        String normalizedEmail = normalizeEmail(email);
        if (password == null || password.isEmpty()
                || password.codePointCount(0, password.length()) > MAX_PASSWORD_LENGTH) {
            throw invalidCredentials();
        }

        Optional<Credentials> credentials = jdbc.query("""
                SELECT id, email, name, role, password_hash
                FROM accounts
                WHERE email = ?
                """, (row, index) -> new Credentials(readAccount(row), row.getString("password_hash")),
                normalizedEmail).stream().findFirst();
        String hash = credentials.map(Credentials::hash).orElse(dummyHash);
        if (!PasswordHashes.matches(password, hash) || credentials.isEmpty()) {
            throw invalidCredentials();
        }
        return credentials.get().account();
    }

    Optional<Account> find(UUID id) {
        return jdbc.query("""
                SELECT id, email, name, role
                FROM accounts
                WHERE id = ?
                """, (row, index) -> readAccount(row), id).stream().findFirst();
    }

    private static String normalizeEmail(String email) {
        String normalized = email == null ? "" : email.strip().toLowerCase(Locale.ROOT);
        if (normalized.length() > 254 || !EMAIL.matcher(normalized).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Введите корректный адрес электронной почты.");
        }
        return normalized;
    }

    private static Account readAccount(ResultSet row) throws SQLException {
        return new Account(row.getObject("id", UUID.class), row.getString("email"),
                row.getString("name"), Account.Role.valueOf(row.getString("role")));
    }

    private static ResponseStatusException invalidCredentials() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Неверная почта или пароль.");
    }

    private record Credentials(Account account, String hash) {}
}
