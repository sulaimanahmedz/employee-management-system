package com.ems.document.repository;

/** Aggregate projection of one employee's document metadata grouped by expiry relative to a reference date. */
public interface DocumentExpiryCounts {
    long getTotal();
    long getNoExpiryDate();
    long getExpired();
    long getDueSoon();
}
