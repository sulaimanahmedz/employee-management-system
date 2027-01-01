package com.ems.emergencycontact.entity;

import com.ems.employee.entity.Employee;

import jakarta.persistence.*;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

@Entity
@Table(name = "emergency_contacts")
public class EmergencyContact {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "employee_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Employee employee;
    @Column(nullable = false, length = 150) private String name;
    @Column(nullable = false, length = 50) private String relationship;
    @Column(nullable = false, length = 30) private String phone;

    protected EmergencyContact() {}
    public EmergencyContact(Employee employee, String name, String relationship, String phone) {
        this.employee = employee;
        update(name, relationship, phone);
    }
    public void update(String name, String relationship, String phone) {
        this.name = name.strip();
        this.relationship = relationship.strip();
        this.phone = phone.strip();
    }
    public Long getId() { return id; }
    public String getName() { return name; }
    public String getRelationship() { return relationship; }
    public String getPhone() { return phone; }
}
