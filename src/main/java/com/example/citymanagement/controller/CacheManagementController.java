package com.example.citymanagement.controller;

import com.example.citymanagement.service.CacheLoggingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/cache")
@Tag(name = "Cache Management", description = "Управление мониторингом кэша")
public class CacheManagementController {

    @Autowired
    private CacheLoggingService cacheLoggingService;

    @Operation(summary = "Включить мониторинг кэша")
    @PostMapping("/monitoring/enable")
    public ResponseEntity<Map<String, Object>> enableCacheMonitoring() {
        cacheLoggingService.enableLogging();

        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("message", "Мониторинг кэша включен через AOP");
        response.put("timestamp", System.currentTimeMillis());

        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Выключить мониторинг кэша")
    @PostMapping("/monitoring/disable")
    public ResponseEntity<Map<String, Object>> disableCacheMonitoring() {
        cacheLoggingService.disableLogging();

        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("message", "Мониторинг кэша выключен");
        response.put("timestamp", System.currentTimeMillis());

        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Получить статистику кэша")
    @GetMapping("/statistics")
    public ResponseEntity<Map<String, Object>> getCacheStatistics() {
        String stats = cacheLoggingService.getStatistics();

        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("statistics", stats);
        response.put("monitoringEnabled", cacheLoggingService.isLoggingEnabled());
        response.put("timestamp", System.currentTimeMillis());

        return ResponseEntity.ok(response);
    }
}