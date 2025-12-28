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

    @Column(name = "minio_file_name")
    private String minioFilename;

    @Column(name = "original_file_name")
    private String originalFilename;

    @Column(name = "file_size_bytes")
    private Long fileSize;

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

    public String getMinioFilename() {
        return minioFilename;
    }

    public void setMinioFilename(String minioFilename) {
        this.minioFilename = minioFilename;
    }

    public String getOriginalFilename() {
        return originalFilename;
    }

    public void setOriginalFilename(String originalFilename) {
        this.originalFilename = originalFilename;
    }

    public Long getFileSize() {
        return fileSize;
    }

    public void setFileSize(Long fileSize) {
        this.fileSize = fileSize;
    }

    public String getFormattedFileSize() {
        if (fileSize == null) return "N/A";

        if (fileSize < 1024) {
            return fileSize + " B";
        } else if (fileSize < 1024 * 1024) {
            return String.format("%.2f KB", fileSize / 1024.0);
        } else {
            return String.format("%.2f MB", fileSize / (1024.0 * 1024.0));
        }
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