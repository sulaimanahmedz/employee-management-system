package com.ems.identity.repository;

import com.ems.identity.entity.Account;
import com.ems.identity.entity.AccountRole;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AccountRepository extends JpaRepository<Account, Long> {
    @org.springframework.data.jpa.repository.Query("select a from Account a where locate(:search, a.login) > 0 and (:role is null or a.role = :role) and (:enabled is null or a.enabled = :enabled)")
    Page<Account> searchDirectory(String search, AccountRole role, Boolean enabled, Pageable pageable);
    Page<Account> findByRole(AccountRole role, Pageable pageable);
    Page<Account> findByEnabled(boolean enabled, Pageable pageable);
    Page<Account> findByRoleAndEnabled(AccountRole role, boolean enabled, Pageable pageable);
    Optional<Account> findByLogin(String login);
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select a from Account a where a.login = :login")
    Optional<Account> lockByLogin(String login);
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select a from Account a order by a.id")
    java.util.List<Account> lockAll();
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select a from Account a where a.resetDigest = :digest")
    Optional<Account> lockByResetDigest(String digest);

}
