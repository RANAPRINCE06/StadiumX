package com.stadiumx.ticketing.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(
        name = "ticket_issuance_records",
        uniqueConstraints = {
                @UniqueConstraint(name = "uq_ticket_issuance_customer_ticket", columnNames = {"customer_ticket_id"}),
                @UniqueConstraint(name = "uq_ticket_issuance_payment_seat", columnNames = {"payment_reconciliation_id", "official_seat_id"})
        }
)
public class TicketIssuanceRecordEntity extends BaseEntity {

    @Column(name = "payment_reconciliation_id", nullable = false)
    private UUID paymentReconciliationId;

    @Column(name = "customer_ticket_id", nullable = false)
    private UUID customerTicketId;

    @Column(name = "official_seat_id", nullable = false)
    private UUID officialSeatId;

    @Column(name = "issued_at", nullable = false)
    private Instant issuedAt = Instant.now();

    public TicketIssuanceRecordEntity() {
    }

    public UUID getPaymentReconciliationId() { return paymentReconciliationId; }
    public void setPaymentReconciliationId(UUID paymentReconciliationId) { this.paymentReconciliationId = paymentReconciliationId; }

    public UUID getCustomerTicketId() { return customerTicketId; }
    public void setCustomerTicketId(UUID customerTicketId) { this.customerTicketId = customerTicketId; }

    public UUID getOfficialSeatId() { return officialSeatId; }
    public void setOfficialSeatId(UUID officialSeatId) { this.officialSeatId = officialSeatId; }

    public Instant getIssuedAt() { return issuedAt; }
    public void setIssuedAt(Instant issuedAt) { this.issuedAt = issuedAt; }
}
