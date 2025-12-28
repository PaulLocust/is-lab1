package com.example.citymanagement.controller;

import com.example.citymanagement.model.ImportHistory;
import com.example.citymanagement.service.ImportHistoryService;
import com.example.citymanagement.service.MinioStorageService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/import")
@Tag(name = "File Download", description = "API для скачивания файлов импорта")
public class FileDownloadController {

    @Autowired
    private ImportHistoryService importHistoryService;

    @Autowired
    private MinioStorageService minioStorageService;

    @Operation(summary = "Скачать оригинальный файл импорта")
    @GetMapping("/download/{importId}")
    public ResponseEntity<?> downloadImportFile(@PathVariable Long importId) {
        try {
            ImportHistory importHistory = importHistoryService.getImportHistoryById(importId);

            if (importHistory == null) {
                return ResponseEntity.notFound().build();
            }

            if (importHistory.getMinioFilename() == null) {
                return ResponseEntity.badRequest().body(createErrorResponse("Файл не найден в хранилище"));
            }

            byte[] fileContent = minioStorageService.downloadFile(importHistory.getMinioFilename());

            ByteArrayResource resource = new ByteArrayResource(fileContent);

            String filename = importHistory.getOriginalFilename() != null ?
                    importHistory.getOriginalFilename() :
                    "import_" + importId + ".csv";

            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION,
                            "attachment; filename=\"" + filename + "\"")
                    .contentType(MediaType.APPLICATION_OCTET_STREAM)
                    .contentLength(fileContent.length)
                    .body(resource);

        } catch (Exception e) {
            return ResponseEntity.internalServerError()
                    .body(createErrorResponse("Ошибка скачивания файла: " + e.getMessage()));
        }
    }

    @Operation(summary = "Получить информацию о файле импорта")
    @GetMapping("/file-info/{importId}")
    public ResponseEntity<Map<String, Object>> getFileInfo(@PathVariable Long importId) {
        Map<String, Object> response = new HashMap<>();

        try {
            ImportHistory importHistory = importHistoryService.getImportHistoryById(importId);

            if (importHistory == null) {
                response.put("success", false);
                response.put("message", "Операция импорта не найдена");
                return ResponseEntity.status(404).body(response);
            }

            boolean fileExists = importHistory.getMinioFilename() != null;

            response.put("success", true);
            response.put("importId", importId);
            response.put("originalFilename", importHistory.getOriginalFilename());
            response.put("minioFilename", importHistory.getMinioFilename());
            response.put("fileExists", fileExists);
            response.put("fileSize", importHistory.getFileSize());
            response.put("formattedFileSize", importHistory.getFormattedFileSize());
            response.put("importDate", importHistory.getImportDate());
            response.put("downloadUrl", "/api/import/download/" + importId);

            return ResponseEntity.ok(response);

        } catch (Exception e) {
            response.put("success", false);
            response.put("message", "Ошибка получения информации о файле: " + e.getMessage());
            return ResponseEntity.status(500).body(response);
        }
    }

    private Map<String, String> createErrorResponse(String message) {
        Map<String, String> error = new HashMap<>();
        error.put("error", message);
        return error;
    }
}