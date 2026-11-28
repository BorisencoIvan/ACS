package md.acs.orders;

import java.util.List;

import jakarta.servlet.http.HttpServletRequest;
import md.acs.accounts.Account.Role;
import md.acs.accounts.AccountSessions;
import md.acs.orders.ShopOrder.Status;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class OrderController {
    private final OrderService orders;
    private final AccountSessions sessions;

    public OrderController(OrderService orders, AccountSessions sessions) {
        this.orders = orders;
        this.sessions = sessions;
    }

    @GetMapping("/orders")
    public List<ShopOrder> list(HttpServletRequest request) {
        return orders.findForAccount(sessions.requireRole(request, Role.CUSTOMER).id());
    }

    @PostMapping(value = "/orders", consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ShopOrder create(@RequestBody CheckoutInput checkout, HttpServletRequest request) {
        return orders.create(sessions.requireRole(request, Role.CUSTOMER).id(), checkout);
    }

    @GetMapping("/admin/orders")
    public List<ShopOrder> adminList(HttpServletRequest request) {
        sessions.requireRole(request, Role.ADMIN);
        return orders.findAll();
    }

    @PutMapping(value = "/admin/orders/{id}/status", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ShopOrder changeStatus(@PathVariable("id") long id, @RequestBody StatusChange change,
                                  HttpServletRequest request) {
        sessions.requireRole(request, Role.ADMIN);
        return orders.changeStatus(id, change.status());
    }

    public record StatusChange(Status status) {}
}
