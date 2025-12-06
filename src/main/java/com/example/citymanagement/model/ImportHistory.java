package com.example.citymanagement.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDateTime;

@Entity
@Table(name = "import_history")
public class ImportHistory {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "filename", nullable = false)
    @NotNull
    private String filename;

    @Column(name = "import_date", nullable = false)
    @NotNull
    private LocalDateTime importDate;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    @NotNull
    private ImportStatus status;

    @Column(name = "records_processed")
    private Integer recordsProcessed;

    @Column(name = "records_imported")
    private Integer recordsImported;

    @Column(name = "error_message", length = 1000)
    private String errorMessage;

    // Конструкторы
    public ImportHistory() {
        this.importDate = LocalDateTime.now();
    }

    public ImportHistory(String filename) {
        this();
        this.filename = filename;
        this.status = ImportStatus.IN_PROGRESS;
    }

    public ImportHistory(String filename, ImportStatus status) {
        this();
        this.filename = filename;
        this.status = status;
    }

    // Геттеры и сеттеры
    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getFilename() {
        return filename;
    }

    public void setFilename(String filename) {
        this.filename = filename;
    }

    public LocalDateTime getImportDate() {
        return importDate;
    }

    public void setImportDate(LocalDateTime importDate) {
        this.importDate = importDate;
    }

    public ImportStatus getStatus() {
        return status;
    }

    public void setStatus(ImportStatus status) {
        this.status = status;
    }

    public Integer getRecordsProcessed() {
        return recordsProcessed;
    }

    public void setRecordsProcessed(Integer recordsProcessed) {
        this.recordsProcessed = recordsProcessed;
    }

    public Integer getRecordsImported() {
        return recordsImported;
    }

    public void setRecordsImported(Integer recordsImported) {
        this.recordsImported = recordsImported;
    }

    public String getErrorMessage() {
        return errorMessage;
    }

    public void setErrorMessage(String errorMessage) {
        this.errorMessage = errorMessage;
    }

    @Override
    public String toString() {
        return "ImportHistory{" +
                "id=" + id +
                ", filename='" + filename + '\'' +
                ", importDate=" + importDate +
                ", status=" + status +
                ", recordsProcessed=" + recordsProcessed +
                ", recordsImported=" + recordsImported +
                ", errorMessage='" + errorMessage + '\'' +
                '}';
    }
}