package md.acs.accounts;

import java.io.Serializable;
import java.util.UUID;

public record Account(UUID id, String email, String name, Role role) implements Serializable {
    private static final long serialVersionUID = 1L;

    public enum Role {
        CUSTOMER, ADMIN, MASTER
    }
}
