package md.acs.accounts;

import java.util.UUID;

public record Account(UUID id, String email, String name, Role role) {
    public enum Role {
        CUSTOMER, ADMIN, MASTER
    }
}
