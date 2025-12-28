package com.example.citymanagement.controller;

import com.example.citymanagement.service.ImportService2PC;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/import")
@Tag(name = "City Import", description = "Импорт городов с распределенными транзакциями")
public class ImportController2PC {

    @Autowired
    private ImportService2PC importService2PC;

    @Operation(summary = "Импорт городов с двухфазным коммитом")
    @PostMapping("/transactional")
    public ResponseEntity<Map<String, Object>> importCitiesTransactional(
            @RequestParam("file") MultipartFile file) {

        Map<String, Object> response = new HashMap<>();

        if (file.isEmpty()) {
            response.put("success", false);
            response.put("message", "Файл не может быть пустым");
            return ResponseEntity.badRequest().body(response);
        }

        if (!file.getOriginalFilename().toLowerCase().endsWith(".csv")) {
            response.put("success", false);
            response.put("message", "Поддерживаются только CSV файлы");
            return ResponseEntity.badRequest().body(response);
        }

        try {
            var importHistory = importService2PC.importCitiesWithTransaction(file);

            response.put("success", true);
            response.put("message", "Импорт выполнен с распределенной транзакцией");
            response.put("importId", importHistory.getId());
            response.put("status", importHistory.getStatus());
            response.put("processed", importHistory.getRecordsProcessed());
            response.put("imported", importHistory.getRecordsImported());
            response.put("minioFile", importHistory.getMinioFilename());
            response.put("originalFile", importHistory.getOriginalFilename());

            return ResponseEntity.ok(response);

        } catch (Exception e) {
            response.put("success", false);
            response.put("message", "Ошибка импорта: " + e.getMessage());
            response.put("transaction", "rolled-back");

            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(response);
        }
    }
}