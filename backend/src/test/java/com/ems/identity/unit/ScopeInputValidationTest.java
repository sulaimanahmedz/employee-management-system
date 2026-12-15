package com.ems.identity.unit;

import com.ems.identity.dto.ScopeInput;
import jakarta.validation.Validation;
import java.util.Collections;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class ScopeInputValidationTest {
    @Test void apiEnforcesPositiveIdsAndTeamLimitWithoutRestrictingLongPrecision() {
        try(var factory=Validation.buildDefaultValidatorFactory()) {
            var validator=factory.getValidator();
            assertTrue(validator.validate(new ScopeInput(null,List.of())).isEmpty());
            assertTrue(validator.validate(new ScopeInput(Long.MAX_VALUE,Collections.nCopies(100,Long.MAX_VALUE))).isEmpty());
            assertFalse(validator.validate(new ScopeInput(0L,List.of())).isEmpty());
            assertFalse(validator.validate(new ScopeInput(-1L,List.of())).isEmpty());
            assertFalse(validator.validate(new ScopeInput(null,null)).isEmpty());
            assertFalse(validator.validate(new ScopeInput(null,Collections.singletonList(null))).isEmpty());
            assertFalse(validator.validate(new ScopeInput(null,List.of(0L))).isEmpty());
            assertFalse(validator.validate(new ScopeInput(null,Collections.nCopies(101,1L))).isEmpty());
        }
    }
}
