package com.ems.document.service;

import com.ems.document.dto.DocumentExpirySummaryResponse;
import com.ems.document.dto.DocumentRequest;
import com.ems.document.dto.DocumentResponse;
import com.ems.document.dto.ExpiringDocumentResponse;
import com.ems.document.entity.EmployeeDocument;
import com.ems.document.repository.EmployeeDocumentRepository;
import com.ems.document.repository.ExpiringDocument;
import com.ems.employee.entity.Employee;
import com.ems.employee.entity.EmployeeStatus;
import com.ems.employee.repository.EmployeeRepository;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional(readOnly = true)
public class EmployeeDocumentService {
    private final EmployeeRepository employees;
    private final EmployeeDocumentRepository documents;
    private final Clock clock;
    /** Documents expiring from the reference date through this many following days count as due soon. */
    public static final int DUE_SOON_DAYS = 30;
    private static final LocalDate EARLIEST_REFERENCE = LocalDate.of(1, 1, 1);
    private static final LocalDate LATEST_REFERENCE = LocalDate.of(9999, 12, 31);
    @Autowired
    public EmployeeDocumentService(EmployeeRepository employees, EmployeeDocumentRepository documents) {
        this(employees, documents, Clock.systemUTC());
    }
    public EmployeeDocumentService(EmployeeRepository employees, EmployeeDocumentRepository documents, Clock clock) {
        this.employees = employees;
        this.documents = documents;
        this.clock = clock;
    }
    private static void requireValidPage(int page) {
        if (page < 0 || (long) page * 10 > Integer.MAX_VALUE)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid document page");
    }
    /** The requested date, or the current UTC date when absent; label names the date in the error. */
    private LocalDate referenceDate(LocalDate asOf, String label) {
        LocalDate reference = asOf == null ? LocalDate.now(clock) : asOf;
        if (reference.isBefore(EARLIEST_REFERENCE) || reference.isAfter(LATEST_REFERENCE))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, label + " must be between 0001-01-01 and 9999-12-31");
        return reference;
    }
    private Employee employee(Long id) {
        return employees.findById(id).orElseThrow(() ->
            new ResponseStatusException(HttpStatus.NOT_FOUND, "Employee not found"));
    }
    public List<DocumentResponse> list(Long employeeId) {
        employee(employeeId);
        return documents.findByEmployeeIdOrderByIdDesc(employeeId).stream().map(DocumentResponse::from).toList();
    }
    public DocumentResponse.Page page(Long employeeId, int page, java.time.LocalDate expiresBy, EmployeeDocument.Category category, String searchText) {
        employee(employeeId);
        requireValidPage(page);
        if (searchText.length() > 150) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Document search must be at most 150 characters");
        }
        String term = searchText.strip().toLowerCase(Locale.ROOT);
        var pageable = org.springframework.data.domain.PageRequest.of(
            page, 10, org.springframework.data.domain.Sort.by("id").descending());
        org.springframework.data.jpa.domain.Specification<EmployeeDocument> filter =
            (root, query, cb) -> cb.equal(root.get("employee").get("id"), employeeId);
        if (expiresBy != null) filter = filter.and((root, query, cb) -> cb.lessThanOrEqualTo(root.get("expiresOn"), expiresBy));
        if (category != null) filter = filter.and((root, query, cb) -> cb.equal(root.get("category"), category));
        if (!term.isEmpty()) {
            filter = filter.and((root, criteria, cb) ->
                cb.greaterThan(cb.locate(cb.lower(root.get("name")), term), 0));
        }
        var result = documents.findAll(filter, pageable);
        return new DocumentResponse.Page(result.getContent().stream().map(DocumentResponse::from).toList(),
            page, result.getTotalPages(), result.getTotalElements());
    }
    /** Counts all of the employee's documents by expiry status; asOf defaults to the current UTC date. */
    public DocumentExpirySummaryResponse expirySummary(Long employeeId, LocalDate asOf) {
        employee(employeeId);
        LocalDate reference = referenceDate(asOf, "Summary date");
        LocalDate dueBy = reference.plusDays(DUE_SOON_DAYS);
        var counts = documents.expiryCounts(employeeId, reference, dueBy);
        return DocumentExpirySummaryResponse.of(reference, dueBy, counts.getTotal(), counts.getNoExpiryDate(),
            counts.getExpired(), counts.getDueSoon());
    }
    /** Expired and due-soon records of all employees who are not inactive; asOf defaults to the current UTC date. */
    public ExpiringDocumentResponse expiring(LocalDate asOf, int page) {
        requireValidPage(page);
        LocalDate reference = referenceDate(asOf, "Expiry reference date");
        LocalDate dueBy = reference.plusDays(DUE_SOON_DAYS);
        var result = documents.expiringBy(dueBy, EmployeeStatus.INACTIVE, PageRequest.of(page, 10));
        return new ExpiringDocumentResponse(reference, dueBy,
            result.getContent().stream().map(document -> expiringItem(document, reference)).toList(),
            page, result.getTotalPages(), result.getTotalElements());
    }
    private static ExpiringDocumentResponse.Item expiringItem(ExpiringDocument document, LocalDate reference) {
        return new ExpiringDocumentResponse.Item(document.getDocumentId(), document.getEmployeeId(), document.getFirstName(),
            document.getLastName(), document.getDepartment(), document.getName(), document.getCategory(),
            document.getExpiresOn(), document.getExpiresOn().isBefore(reference));
    }
    @Transactional
    public DocumentResponse create(Long employeeId, DocumentRequest request) {
        var saved = documents.saveAndFlush(new EmployeeDocument(employee(employeeId), request.name(), request.category(), request.expiresOn()));
        return DocumentResponse.from(saved);
    }
    public DocumentResponse get(Long employeeId, Long documentId) {
        employee(employeeId);
        return DocumentResponse.from(find(employeeId, documentId));
    }
    @Transactional
    public DocumentResponse update(Long employeeId, Long documentId, DocumentRequest request) {
        employee(employeeId);
        var document = find(employeeId, documentId);
        document.update(request.name(), request.category(), request.expiresOn());
        return DocumentResponse.from(documents.saveAndFlush(document));
    }
    @Transactional
    public void delete(Long employeeId, Long documentId) {
        employee(employeeId);
        documents.delete(find(employeeId, documentId));
    }
    private EmployeeDocument find(Long employeeId, Long documentId) {
        return documents.findByIdAndEmployeeId(documentId, employeeId).orElseThrow(() ->
            new ResponseStatusException(HttpStatus.NOT_FOUND, "Document metadata not found"));
    }
}
