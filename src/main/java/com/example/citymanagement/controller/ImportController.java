package com.example.citymanagement.controller;

import com.example.citymanagement.model.ImportHistory;
import com.example.citymanagement.model.ImportStatus;
import com.example.citymanagement.service.ImportService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.ConstraintViolationException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.TransactionSystemException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;


import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/import")
@Tag(name = "Import Controller", description = "API для импорта городов и управления историей импорта")
public class ImportController {

    @Autowired
    private ImportService importService;

    @Operation(summary = "Импорт городов из CSV файла")
    @PostMapping("/cities")
    public ResponseEntity<Map<String, Object>> importCities(
            @RequestParam("file") MultipartFile file) {

        System.out.println("=== НАЧАЛО ИМПОРТА ЧЕРЕЗ КОНТРОЛЛЕР ===");
        System.out.println("Файл: " + file.getOriginalFilename() + ", размер: " + file.getSize());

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
            ImportHistory importHistory = importService.importCitiesFromCSV(file);

            // Формируем детализированный ответ
            if (importHistory.getStatus() == ImportStatus.COMPLETED) {
                response.put("success", true);
                response.put("importHistory", importHistory);
                response.put("message", "Импорт успешно завершен");
                response.put("details", String.format(
                        "Обработано: %d записей, импортировано: %d городов",
                        importHistory.getRecordsProcessed(),
                        importHistory.getRecordsImported()
                ));

                return ResponseEntity.ok(response);

            } else if (importHistory.getStatus() == ImportStatus.FAILED) {
                // ВАЖНО: Возвращаем 200 OK даже при ошибке, но с success=false
                // чтобы фронтенд мог обработать ошибку
                response.put("success", false);
                response.put("importHistory", importHistory);
                response.put("message", "Import failed");
                response.put("details", "The import could not be completed due to validation errors");

                // Добавляем ошибки валидации для отображения
                if (importHistory.getErrorMessage() != null && !importHistory.getErrorMessage().isEmpty()) {
                    List<String> validationErrors = formatValidationErrors(importHistory.getErrorMessage());
                    response.put("validationErrors", validationErrors);
                }

                return ResponseEntity.ok(response); // Возвращаем 200, а не 400
            }

            // Fallback
            response.put("success", false);
            response.put("message", "Неизвестный статус импорта");
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(response);

        } catch (Exception e) {
            System.err.println("Общая ошибка при импорте: " + e.getMessage());
            e.printStackTrace();

            response.put("success", false);
            response.put("message", "Error during import");
            response.put("error", e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(response);
        }
    }

    @Operation(summary = "Получить историю операций импорта")
    @GetMapping("/history")
    public ResponseEntity<Map<String, Object>> getImportHistory(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {

        Map<String, Object> response = new HashMap<>();

        try {
            Pageable pageable = PageRequest.of(page, size);
            Page<ImportHistory> historyPage = importService.getAllImportHistory(pageable);

            response.put("success", true);
            response.put("importHistory", historyPage.getContent());
            response.put("currentPage", historyPage.getNumber());
            response.put("totalPages", historyPage.getTotalPages());
            response.put("totalElements", historyPage.getTotalElements());
            response.put("size", size);

            return ResponseEntity.ok(response);

        } catch (Exception e) {
            response.put("success", false);
            response.put("message", "Ошибка загрузки истории импорта: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(response);
        }
    }

    @Operation(summary = "Получить детали операции импорта по ID")
    @GetMapping("/history/{id}")
    public ResponseEntity<Map<String, Object>> getImportHistoryById(
            @PathVariable Long id) {

        Map<String, Object> response = new HashMap<>();

        try {
            ImportHistory importHistory = importService.getImportHistoryById(id);

            if (importHistory != null) {
                response.put("success", true);
                response.put("importHistory", importHistory);
                return ResponseEntity.ok(response);
            } else {
                response.put("success", false);
                response.put("message", "Операция импорта с ID " + id + " не найдена");
                return ResponseEntity.status(HttpStatus.NOT_FOUND).body(response);
            }

        } catch (Exception e) {
            response.put("success", false);
            response.put("message", "Ошибка загрузки деталей импорта: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(response);
        }
    }

    @Operation(summary = "Получить шаблон CSV файла для импорта")
    @GetMapping("/template")
    public ResponseEntity<String> getCsvTemplate() {
        String template = """
        name;coord_x;coord_y;area;population;establishment_date;capital;meters_above_sea_level;car_code;climate;standard_of_living;governor_height
        Москва;55;37.6173;2561;12655000;1147-01-01T00:00:00;true;150;177;RAIN_FOREST;HIGH;1.85
        Санкт-Петербург;59;30.3351;1439;5383000;1703-05-27T00:00:00;false;3;78;OCEANIC;HIGH;1.80
        Новосибирск;55;82.9357;503;1620000;1893-01-01T00:00:00;false;151;54;TROPICAL_SAVANNA;HIGH;1.75
        Екатеринбург;56;60.5975;468;1495000;1723-11-07T00:00:00;false;237;66;RAIN_FOREST;LOW;1.78
        Казань;55;49.1088;425;1257000;1005-01-01T00:00:00;false;116;16;OCEANIC;VERY_LOW;1.82
        """;

        return ResponseEntity.ok()
                .header("Content-Type", "text/csv")
                .header("Content-Disposition", "attachment; filename=city_import_template.csv")
                .body(template);
    }

    // Метод для форматирования ошибок валидации
    private List<String> formatValidationErrors(String errorMessage) {
        List<String> formattedErrors = new ArrayList<>();

        if (errorMessage == null || errorMessage.isEmpty()) {
            return formattedErrors;
        }

        // Разделяем ошибки по точке с запятой
        String[] errors = errorMessage.split("; ");

        for (String error : errors) {
            if (error.trim().isEmpty()) continue;

            String formattedError = error.trim();

            // Добавляем понятные сообщения для известных ошибок
            if (error.contains("Высота над уровнем моря")) {
                formattedError = extractAndFormatHeightError(error);
            } else if (error.contains("уже используется другим городом")) {
                formattedError = extractAndFormatUniquenessError(error);
            } else if (error.contains("обязателен")) {
                formattedError = extractAndFormatRequiredFieldError(error);
            } else if (error.contains("Город с названием")) {
                formattedError = extractAndFormatCityNameError(error);
            } else if (error.contains("Код автомобиля")) {
                formattedError = extractAndFormatCarCodeError(error);
            } else if (error.contains("губернатор")) {
                formattedError = extractAndFormatGovernorError(error);
            }

            formattedErrors.add(formattedError);
        }

        return formattedErrors;
    }

    private String extractAndFormatHeightError(String error) {
        try {
            String numberStr = error.replaceAll("[^0-9]", " ").trim().split(" ")[0];
            int height = Integer.parseInt(numberStr);

            return String.format(
                    "Нарушение уникальности высоты: значение %d м уже используется другим городом. " +
                            "Каждый город должен иметь уникальную высоту над уровнем моря.",
                    height
            );
        } catch (Exception e) {
            return "Нарушение уникальности высоты над уровнем моря";
        }
    }

    private String extractAndFormatUniquenessError(String error) {
        return error;
    }

    private String extractAndFormatRequiredFieldError(String error) {
        return error + ". Пожалуйста, заполните это поле в CSV файле.";
    }

    private String extractAndFormatCityNameError(String error) {
        return "Нарушение уникальности названия города: " + error;
    }

    private String extractAndFormatCarCodeError(String error) {
        try {
            String numberStr = error.replaceAll("[^0-9]", " ").trim().split(" ")[0];
            int carCode = Integer.parseInt(numberStr);

            return String.format(
                    "Нарушение уникальности кода автомобиля: значение %d уже используется в данном климатическом поясе. " +
                            "Код автомобиля должен быть уникальным в пределах каждого климатического пояса.",
                    carCode
            );
        } catch (Exception e) {
            return "Нарушение уникальности кода автомобиля";
        }
    }

    private String extractAndFormatGovernorError(String error) {
        return "Нарушение ограничений губернатора: " + error;
    }

    // Метод для извлечения понятного сообщения об ошибке целостности
    private String extractConstraintViolationMessage(DataIntegrityViolationException e) {
        Throwable rootCause = e.getRootCause();
        if (rootCause != null) {
            String message = rootCause.getMessage();

            // PostgreSQL ошибки
            if (message.contains("duplicate key")) {
                return "Нарушение уникальности: запись с такими данными уже существует в базе данных";
            } else if (message.contains("not-null")) {
                return "Обязательное поле не заполнено";
            } else if (message.contains("foreign key")) {
                return "Нарушение ссылочной целостности: связанный объект не найден";
            } else if (message.contains("check constraint")) {
                return "Нарушение проверочного ограничения базы данных";
            } else if (message.contains("unique constraint")) {
                return "Нарушение ограничения уникальности";
            }

            return message;
        }
        return e.getMessage();
    }

    // Метод для получения корневой причины исключения
    private Throwable getRootCause(Throwable throwable) {
        Throwable cause = throwable;
        while (cause.getCause() != null && cause.getCause() != cause) {
            cause = cause.getCause();
        }
        return cause;
    }
}