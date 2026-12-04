package com.ems.identity.unit;

import com.ems.identity.repository.SecurityEventRepository;
import com.ems.identity.service.AuditTrailService;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class SecurityEventPeriodTest {
    @Test void rejectsEmptyOrReversedPeriodsBeforeRepositoryAccess() {
        var repository=mock(SecurityEventRepository.class);var service=new AuditTrailService(repository);
        var start=Instant.parse("2026-12-04T00:00:00Z");
        assertThrows(IllegalArgumentException.class,()->service.list(0,null,null,null,start,start));
        assertThrows(IllegalArgumentException.class,()->service.list(0,null,null,null,start,start.minusSeconds(1)));
        verifyNoInteractions(repository);
    }
    @Test void delegatesBothOpenBoundsAndClosedPeriodsBeforePaging() {
        var repository=mock(SecurityEventRepository.class);var service=new AuditTrailService(repository);
        var start=Instant.parse("2026-12-04T00:00:00Z");var end=start.plusSeconds(86400);
        when(repository.findPeriodEvents(any(),any(),any(),any(),any(),any())).thenReturn(Page.empty());
        assertTrue(service.list(0,null,null,null,start,null).isEmpty());
        assertTrue(service.list(0,null,null,null,null,end).isEmpty());
        assertTrue(service.list(1,null,9L,7L,start,end).isEmpty());
        verify(repository).findPeriodEvents(eq(null),eq(9L),eq(7L),eq(start),eq(end),argThat((Pageable p)->p.getPageNumber()==1 && p.getPageSize()==20 && p.getSort().getOrderFor("id").isDescending()));
    }
}
