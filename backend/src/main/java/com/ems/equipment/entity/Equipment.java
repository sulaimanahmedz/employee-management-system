package com.ems.equipment.entity;

import com.ems.employee.entity.Employee;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.util.Locale;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

@Entity
@Table(name = "employee_equipment", uniqueConstraints =
    @UniqueConstraint(name = "uk_equipment_outstanding_tag", columnNames = "outstanding_tag"))
public class Equipment {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "employee_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Employee employee;
    @Column(nullable = false, length = 100) private String name;
    @Column(nullable = false, length = 50) private String assetTag;
    // Case-insensitive tag while the item is out, null once returned. The unique constraint
    // ignores nulls, so a tag has one current holder and any number of past ones.
    @Column(name = "outstanding_tag", length = 50) private String outstandingTag;
    @Column(nullable = false) private LocalDate issuedOn;
    private LocalDate returnedOn;

    protected Equipment() {}
    public Equipment(Employee employee, String name, String assetTag, LocalDate issuedOn) {
        this.employee = employee;
        this.name = name.strip();
        this.assetTag = assetTag.strip();
        this.outstandingTag = this.assetTag.toUpperCase(Locale.ROOT);
        this.issuedOn = issuedOn;
    }
    public void recordReturn(LocalDate returnedOn) {
        this.returnedOn = returnedOn;
        this.outstandingTag = null;
    }
    public Long getId() { return id; }
    public String getName() { return name; }
    public String getAssetTag() { return assetTag; }
    public LocalDate getIssuedOn() { return issuedOn; }
    public LocalDate getReturnedOn() { return returnedOn; }
}
