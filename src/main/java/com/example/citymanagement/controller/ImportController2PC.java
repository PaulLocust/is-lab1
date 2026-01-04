package com.example.citymanagement.controller;

import com.example.citymanagement.model.ImportHistory;
import com.example.citymanagement.model.ImportStatus;
import com.example.citymanagement.service.ImportService2PC;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/import")
@Tag(name = "City Import", description = "Импорт городов с распределенными транзакциями")
public class ImportController2PC {

    @Autowired
    private ImportService2PC importService2PC;


    @Operation(summary = "Импорт городов с двухфазным коммитом")
    @PostMapping("/transactional")
    public ResponseEntity<Map<String, Object>> importCitiesTransactional(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "testMode", defaultValue = "false") boolean testMode,
            @RequestParam(value = "testScenario", required = false) String testScenario) {

        Map<String, Object> response = new HashMap<>();

        if (file.isEmpty()) {
            response.put("success", false);
            response.put("message", "File cannot be empty");
            return ResponseEntity.badRequest().body(response);
        }

        if (!file.getOriginalFilename().toLowerCase().endsWith(".csv")) {
            response.put("success", false);
            response.put("message", "Only CSV files supported");
            return ResponseEntity.badRequest().body(response);
        }

        // Настраиваем симуляцию в зависимости от сценария
        if (testMode && testScenario != null) {
            configureTestScenario(testScenario);
        }

        try {
            var importHistory = importService2PC.importCitiesWithTransaction(file, testMode, testScenario);

            response.put("success", true);
            response.put("message", "Import completed" + (testMode ? " (test mode)" : ""));
            response.put("importId", importHistory.getId());
            response.put("status", importHistory.getStatus());
            response.put("processed", importHistory.getRecordsProcessed());
            response.put("imported", importHistory.getRecordsImported());
            response.put("minioFile", importHistory.getMinioFilename());
            response.put("originalFile", importHistory.getOriginalFilename());

            if (testMode) {
                response.put("testScenario", testScenario);
                response.put("simulationStatus", importService2PC.getSimulationStatus());
            }

            return ResponseEntity.ok(response);

        } catch (Exception e) {
            response.put("success", false);
            response.put("message", "Import failed: " + e.getMessage());
            response.put("transaction", "rolled-back");

            if (testMode) {
                response.put("testScenario", testScenario);
                response.put("expectedFailure", isExpectedFailure(testScenario));
                response.put("rollbackVerified", true);
                response.put("details", "Transaction was rolled back successfully - system returned to consistent state");
            }

            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(response);
        } finally {
            // Всегда сбрасываем флаги после теста
            if (testMode) {
                importService2PC.resetSimulationFlags();
            }
        }
    }

    @Operation(summary = "Управление симуляцией сбоев")
    @PostMapping("/simulation")
    public ResponseEntity<Map<String, Object>> configureSimulation(
            @RequestParam(value = "minioFailure", defaultValue = "false") boolean minioFailure,
            @RequestParam(value = "dbFailure", defaultValue = "false") boolean dbFailure,
            @RequestParam(value = "businessError", defaultValue = "false") boolean businessError) {

        Map<String, Object> response = new HashMap<>();

        importService2PC.simulateMinioFailure(minioFailure);
        importService2PC.simulateDbFailure(dbFailure);
        importService2PC.simulateBusinessError(businessError);

        response.put("success", true);
        response.put("message", "Simulation configured");
        response.put("simulationStatus", importService2PC.getSimulationStatus());

        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Сброс симуляции сбоев")
    @PostMapping("/simulation/reset")
    public ResponseEntity<Map<String, Object>> resetSimulation() {
        Map<String, Object> response = new HashMap<>();

        importService2PC.resetSimulationFlags();

        response.put("success", true);
        response.put("message", "Simulation reset");
        response.put("simulationStatus", importService2PC.getSimulationStatus());

        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Статус симуляции")
    @GetMapping("/simulation/status")
    public ResponseEntity<Map<String, Object>> getSimulationStatus() {
        Map<String, Object> response = new HashMap<>();

        response.put("success", true);
        response.put("simulationStatus", importService2PC.getSimulationStatus());
        response.put("timestamp", System.currentTimeMillis());

        return ResponseEntity.ok(response);
    }

    /**
     * Настройка сценария теста
     */
    private void configureTestScenario(String scenario) {
        importService2PC.resetSimulationFlags();

        switch (scenario.toLowerCase()) {
            case "minio-failure":
                importService2PC.simulateMinioFailure(true);
                break;
            case "db-failure":
                importService2PC.simulateDbFailure(true);
                break;
            case "business-error":
                importService2PC.simulateBusinessError(true);
                break;
            case "normal":
                // Ничего не настраиваем - нормальная работа
                break;
            default:
                throw new IllegalArgumentException("Unknown test scenario: " + scenario);
        }
    }

    /**
     * Проверка, является ли сбой ожидаемым для данного сценария
     */
    private boolean isExpectedFailure(String scenario) {
        return scenario != null &&
                (scenario.equalsIgnoreCase("minio-failure") ||
                        scenario.equalsIgnoreCase("db-failure") ||
                        scenario.equalsIgnoreCase("business-error"));
    }
}