package com.example.citymanagement.service;

import com.example.citymanagement.model.*;
import com.example.citymanagement.repository.ImportHistoryRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;

@Service
@Transactional
public class ImportService2PC {

    @Autowired
    private CityService cityService;

    @Autowired
    private MinioStorageService minioStorageService;

    @Autowired
    private ImportHistoryRepository importHistoryRepository;

    // Флаги для симуляции сбоев
    private static volatile boolean simulateMinioFailure = false;
    private static volatile boolean simulateDbFailure = false;
    private static volatile boolean simulateBusinessError = false;
    private static volatile int failAtStep = 0; // 0 = не симулировать

    @Transactional
    public ImportHistory importCitiesWithTransaction(MultipartFile file, boolean testMode, String testScenario) {
        System.out.println("=== STARTING IMPORT TRANSACTION ===");
        if (testMode) {
            System.out.println("TEST MODE: " + testScenario);
        }

        String minioFilename = null;
        ImportHistory importHistory = null;

        try {
            // === ФАЗА 1: ПОДГОТОВКА ===
            System.out.println("Phase 1: Preparation");

            // 1. Сохраняем файл в MinIO
            System.out.println("Step 1: Uploading to MinIO...");

            if (simulateMinioFailure) {
                System.out.println("SIMULATION: MinIO failure triggered!");
                throw new RuntimeException("Simulated MinIO storage failure - storage unavailable");
            }

            minioFilename = minioStorageService.uploadFile(file);
            System.out.println("✓ File uploaded to MinIO: " + minioFilename);

            // 2. Создаем запись в БД
            System.out.println("Step 2: Creating database record...");

            if (simulateDbFailure) {
                System.out.println("SIMULATION: Database failure triggered!");
                throw new RuntimeException("Simulated database failure - connection lost");
            }

            importHistory = new ImportHistory();
            importHistory.setFilename(file.getOriginalFilename());
            importHistory.setOriginalFilename(file.getOriginalFilename());
            importHistory.setMinioFilename(minioFilename);
            importHistory.setFileSize(file.getSize());
            importHistory.setStatus(ImportStatus.IN_PROGRESS);
            importHistory.setImportDate(LocalDateTime.now());

            importHistory = importHistoryRepository.save(importHistory);
            System.out.println("✓ Database record created: ID=" + importHistory.getId());

            // === ФАЗА 2: КОММИТ ===
            System.out.println("Phase 2: Commit operations");

            // 3. Симуляция ошибки бизнес-логики между операциями
            if (simulateBusinessError) {
                System.out.println("SIMULATION: Business logic error triggered between operations!");
                System.out.println("State before error:");
                System.out.println("  - MinIO: File uploaded (" + minioFilename + ")");
                System.out.println("  - Database: Record created (ID=" + importHistory.getId() + ")");
                System.out.println("  - Next step: Would process data and save cities");

                throw new RuntimeException("Simulated business logic error - something went wrong between MinIO and DB operations");
            }

            // 4. Парсим и сохраняем данные
            System.out.println("Step 3: Processing and saving data...");
            List<String> errors = new ArrayList<>();
            List<City> cities = parseCitiesFromFile(file, errors);

            if (!errors.isEmpty()) {
                throw new RuntimeException("Validation errors: " + String.join("; ", errors.subList(0, Math.min(errors.size(), 3))));
            }

            if (cities.isEmpty()) {
                throw new RuntimeException("No valid data found in file");
            }

            int importedCount = 0;
            for (City city : cities) {
                try {
                    cityService.saveCityWithValidation(city);
                    importedCount++;
                    System.out.println("✓ City saved: " + city.getName());
                } catch (Exception e) {
                    throw new RuntimeException("Error saving city '" + city.getName() + "': " + e.getMessage(), e);
                }
            }

            // 5. Обновляем статус
            System.out.println("Step 4: Finalizing transaction...");
            importHistory.setStatus(ImportStatus.COMPLETED);
            importHistory.setRecordsProcessed(cities.size());
            importHistory.setRecordsImported(importedCount);
            importHistory = importHistoryRepository.save(importHistory);

            System.out.println("=== IMPORT COMPLETED SUCCESSFULLY ===");
            System.out.println("Summary:");
            System.out.println("  - MinIO: File saved (" + minioFilename + ")");
            System.out.println("  - Database: " + importedCount + " cities imported");
            System.out.println("  - Transaction: COMMITTED");

            return importHistory;

        } catch (Exception e) {
            // === ОТКАТ ТРАНЗАКЦИИ ===
            System.err.println("=== IMPORT FAILED, INITIATING ROLLBACK ===");
            System.err.println("Error: " + e.getMessage());

            // Логируем состояние перед откатом
            System.err.println("State before rollback:");
            System.err.println("  - MinIO file: " + (minioFilename != null ? minioFilename : "not uploaded"));
            System.err.println("  - DB record: " + (importHistory != null && importHistory.getId() != null ?
                    "exists (ID=" + importHistory.getId() + ")" : "not created"));

            rollbackTransaction(minioFilename, importHistory);

            System.err.println("=== ROLLBACK COMPLETED ===");
            System.err.println("Expected final state:");
            System.err.println("  - MinIO: " + (minioFilename != null ? "file deleted" : "no file"));
            System.err.println("  - Database: " + (importHistory != null ? "record deleted" : "no record"));
            System.err.println("  - Cities: none created");

            throw new RuntimeException("Import failed and was rolled back: " + e.getMessage(), e);
        }
    }

    /**
     * Метод для обычного импорта (без тестов)
     */
    @Transactional
    public ImportHistory importCitiesWithTransaction(MultipartFile file) {
        // Сбрасываем все флаги симуляции
        resetSimulationFlags();
        return importCitiesWithTransaction(file, false, "Normal operation");
    }

    /**
     * Методы для управления симуляцией сбоев
     */
    public void simulateMinioFailure(boolean simulate) {
        simulateMinioFailure = simulate;
        System.out.println("MinIO failure simulation: " + (simulate ? "ENABLED" : "DISABLED"));
    }

    public void simulateDbFailure(boolean simulate) {
        simulateDbFailure = simulate;
        System.out.println("Database failure simulation: " + (simulate ? "ENABLED" : "DISABLED"));
    }

    public void simulateBusinessError(boolean simulate) {
        simulateBusinessError = simulate;
        System.out.println("Business error simulation: " + (simulate ? "ENABLED" : "DISABLED"));
    }

    public void resetSimulationFlags() {
        simulateMinioFailure = false;
        simulateDbFailure = false;
        simulateBusinessError = false;
        failAtStep = 0;
        System.out.println("All simulation flags reset");
    }

    public String getSimulationStatus() {
        return String.format(
                "Simulation status: MinIO=%s, DB=%s, BusinessError=%s",
                simulateMinioFailure ? "FAILURE" : "OK",
                simulateDbFailure ? "FAILURE" : "OK",
                simulateBusinessError ? "ERROR" : "OK"
        );
    }

    private void rollbackTransaction(String minioFilename, ImportHistory importHistory) {
        System.out.println("=== ВЫПОЛНЕНИЕ ОТКАТА ===");

        boolean rollbackSuccessful = true;
        List<String> rollbackErrors = new ArrayList<>();

        // 1. Удаляем файл из MinIO
        if (minioFilename != null) {
            try {
                minioStorageService.deleteFile(minioFilename);
                System.out.println("✓ Файл удален из MinIO: " + minioFilename);
            } catch (Exception e) {
                rollbackSuccessful = false;
                rollbackErrors.add("Ошибка удаления файла из MinIO: " + e.getMessage());
                System.err.println("✗ Ошибка удаления файла из MinIO: " + e.getMessage());
            }
        }

        // 2. Удаляем запись из БД
        if (importHistory != null && importHistory.getId() != null) {
            try {
                importHistoryRepository.delete(importHistory);
                System.out.println("✓ Запись удалена из БД: ID=" + importHistory.getId());
            } catch (Exception e) {
                rollbackSuccessful = false;
                rollbackErrors.add("Ошибка удаления записи из БД: " + e.getMessage());
                System.err.println("✗ Ошибка удаления записи из БД: " + e.getMessage());
            }
        }

        if (rollbackSuccessful) {
            System.out.println("=== ОТКАТ УСПЕШНО ВЫПОЛНЕН ===");
        } else {
            System.err.println("=== ОТКАТ ВЫПОЛНЕН С ОШИБКАМИ ===");
            System.err.println("Ошибки: " + String.join("; ", rollbackErrors));
        }
    }

    private List<City> parseCitiesFromFile(MultipartFile file, List<String> errors) {
        List<City> cities = new ArrayList<>();

        try (BufferedReader reader = new BufferedReader(new InputStreamReader(file.getInputStream()))) {
            String line;
            int lineNumber = 0;

            while ((line = reader.readLine()) != null) {
                lineNumber++;

                // Пропускаем заголовок (первая строка)
                if (lineNumber == 1) {
                    System.out.println("Пропускаем заголовок: " + line);
                    continue;
                }

                // Пропускаем пустые строки
                if (line.trim().isEmpty()) {
                    continue;
                }

                try {
                    City city = parseCityFromCSV(line, errors);
                    if (city != null) {
                        cities.add(city);
                        System.out.println("✓ Строка " + lineNumber + " распарсена: " + city.getName());
                    } else {
                        System.err.println("✗ Строка " + lineNumber + " не распарсена: " + line);
                    }
                } catch (Exception e) {
                    errors.add("Ошибка в строке " + lineNumber + ": " + e.getMessage());
                    System.err.println("✗ Ошибка в строке " + lineNumber + ": " + e.getMessage());
                }
            }

            System.out.println("Всего строк обработано: " + (lineNumber - 1));
            System.out.println("Успешно распарсено городов: " + cities.size());
            System.out.println("Ошибок при парсинге: " + errors.size());

        } catch (Exception e) {
            errors.add("Ошибка чтения файла: " + e.getMessage());
            System.err.println("✗ Ошибка чтения файла: " + e.getMessage());
        }

        return cities;
    }

    private City parseCityFromCSV(String line, List<String> errors) {
        // Используем точку с запятой как разделитель
        String[] fields = line.split(";", -1);

        // Проверяем что есть все 12 полей как в шаблоне
        if (fields.length < 12) {
            errors.add("Недостаточно полей в строке. Ожидается 12 полей, получено: " + fields.length);
            return null;
        }

        try {
            City city = new City();

            // 1. Name (обязательное)
            String name = fields[0].trim();
            if (name.isEmpty()) {
                errors.add("Название города не может быть пустым");
                return null;
            }
            city.setName(name);

            // 2. Coordinates X (обязательное)
            long x;
            try {
                x = Long.parseLong(fields[1].trim());
                if (x > 554) {
                    errors.add("Координата X не может превышать 554");
                    return null;
                }
            } catch (NumberFormatException e) {
                errors.add("Неверный формат координаты X: " + fields[1].trim());
                return null;
            }

            // 3. Coordinates Y (обязательное)
            float y;
            try {
                y = Float.parseFloat(fields[2].trim());
                if (y <= -959) {
                    errors.add("Координата Y должна быть больше -959");
                    return null;
                }
            } catch (NumberFormatException e) {
                errors.add("Неверный формат координаты Y: " + fields[2].trim());
                return null;
            }
            city.setCoordinates(new Coordinates(x, y));

            // 4. Area (обязательное)
            try {
                Integer area = Integer.parseInt(fields[3].trim());
                if (area <= 0) {
                    errors.add("Площадь должна быть больше 0");
                    return null;
                }
                city.setArea(area);
            } catch (NumberFormatException e) {
                errors.add("Неверный формат площади: " + fields[3].trim());
                return null;
            }

            // 5. Population (обязательное)
            try {
                Integer population = Integer.parseInt(fields[4].trim());
                if (population <= 0) {
                    errors.add("Население должно быть больше 0");
                    return null;
                }
                city.setPopulation(population);
            } catch (NumberFormatException e) {
                errors.add("Неверный формат населения: " + fields[4].trim());
                return null;
            }

            // 6. Establishment Date (опциональное)
            if (!fields[5].trim().isEmpty()) {
                try {
                    DateTimeFormatter formatter = DateTimeFormatter.ofPattern("yyyy-MM-dd['T'HH:mm:ss]");
                    LocalDateTime establishmentDate = LocalDateTime.parse(fields[5].trim(), formatter);
                    city.setEstablishmentDate(establishmentDate);
                } catch (DateTimeParseException e) {
                    errors.add("Неверный формат даты основания: " + fields[5].trim());
                }
            }

            // 7. Capital (опциональное)
            if (!fields[6].trim().isEmpty()) {
                try {
                    city.setCapital(Boolean.parseBoolean(fields[6].trim()));
                } catch (Exception e) {
                    errors.add("Неверный формат значения capital: " + fields[6].trim());
                }
            }

            // 8. Meters Above Sea Level (опциональное)
            if (!fields[7].trim().isEmpty()) {
                try {
                    city.setMetersAboveSeaLevel(Long.parseLong(fields[7].trim()));
                } catch (NumberFormatException e) {
                    errors.add("Неверный формат высоты над уровнем моря: " + fields[7].trim());
                }
            }

            // 9. Car Code (опциональное)
            if (!fields[8].trim().isEmpty()) {
                try {
                    Long carCode = Long.parseLong(fields[8].trim());
                    if (carCode <= 0 || carCode > 1000) {
                        errors.add("Код автомобиля должен быть от 1 до 1000, получено: " + carCode);
                        return null;
                    }
                    city.setCarCode(carCode);
                } catch (NumberFormatException e) {
                    errors.add("Неверный формат кода автомобиля: " + fields[8].trim());
                }
            }

            // 10. Climate (обязательное)
            if (!fields[9].trim().isEmpty()) {
                try {
                    Climate climate = Climate.valueOf(fields[9].trim().toUpperCase());
                    city.setClimate(climate);
                } catch (IllegalArgumentException e) {
                    errors.add("Неверное значение климата: " + fields[9].trim() + ". Допустимые значения: RAIN_FOREST, TROPICAL_SAVANNA, OCEANIC");
                    return null;
                }
            } else {
                errors.add("Климат обязателен для заполнения");
                return null;
            }

            // 11. Standard of Living (обязательное)
            if (!fields[10].trim().isEmpty()) {
                try {
                    StandardOfLiving standard = StandardOfLiving.valueOf(fields[10].trim().toUpperCase());
                    city.setStandardOfLiving(standard);
                } catch (IllegalArgumentException e) {
                    errors.add("Неверное значение уровня жизни: " + fields[10].trim() + ". Допустимые значения: HIGH, LOW, VERY_LOW");
                    return null;
                }
            } else {
                errors.add("Уровень жизни обязателен для заполнения");
                return null;
            }

            // 12. Governor Height (обязательное)
            if (!fields[11].trim().isEmpty()) {
                try {
                    float height = Float.parseFloat(fields[11].trim());
                    if (height <= 0) {
                        errors.add("Рост губернатора должен быть больше 0");
                        return null;
                    }
                    Human governor = new Human();
                    governor.setHeight(height);
                    city.setGovernor(governor);
                } catch (NumberFormatException e) {
                    errors.add("Неверный формат роста губернатора: " + fields[11].trim());
                    return null;
                }
            } else {
                errors.add("Рост губернатора обязателен для заполнения");
                return null;
            }

            return city;

        } catch (Exception e) {
            errors.add("Ошибка разбора строки: " + e.getMessage());
            return null;
        }
    }
}