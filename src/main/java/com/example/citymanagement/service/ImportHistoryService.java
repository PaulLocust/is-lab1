package com.example.citymanagement.service;

import com.example.citymanagement.model.ImportHistory;
import com.example.citymanagement.repository.ImportHistoryRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;


@Service
@Transactional
public class ImportHistoryService {

    @Autowired
    private ImportHistoryRepository importHistoryRepository;

    public ImportHistory saveImportHistory(ImportHistory importHistory) {
        return importHistoryRepository.save(importHistory);
    }

    public ImportHistory getImportHistoryById(Long id) {
        return importHistoryRepository.findById(id).orElse(null);
    }

    public Page<ImportHistory> getAllImportHistory(Pageable pageable) {
        return importHistoryRepository.findAllByOrderByImportDateDesc(pageable);
    }

    public ImportHistory createImportHistory(String filename, String minioFilename, Long fileSize) {
        ImportHistory history = new ImportHistory();
        history.setFilename(filename);
        history.setOriginalFilename(filename);
        history.setMinioFilename(minioFilename);
        history.setFileSize(fileSize);
        history.setImportDate(LocalDateTime.now());
        return importHistoryRepository.save(history);
    }

    public void deleteImportHistory(Long id) {
        importHistoryRepository.deleteById(id);
    }
}