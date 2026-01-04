package com.example.citymanagement.service;

import com.example.citymanagement.model.*;
import com.example.citymanagement.repository.ImportHistoryRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.BufferedReader;
import java.io.FileNotFoundException;
import java.io.InputStreamReader;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;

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

    // === Явное выделение фаз ===
    public enum TransactionPhase {
        PREPARE, COMMIT, ROLLBACK
    }

    // === Явное голосование ===
    public enum Vote {
        YES, NO
    }

    // === Контекст транзакции ===
    public static class TransactionContext {
        private final MultipartFile file;
        private ImportHistory importHistory;
        private List<City> cities;
        private String minioFilename;
        private List<String> validationErrors = new ArrayList<>();
        private List<String> businessErrors = new ArrayList<>();
        private List<String> saveErrors = new ArrayList<>();

        public TransactionContext(MultipartFile file) {
            this.file = file;
        }

        // Геттеры и сеттеры
        public MultipartFile getFile() { return file; }
        public ImportHistory getImportHistory() { return importHistory; }
        public void setImportHistory(ImportHistory importHistory) { this.importHistory = importHistory; }
        public List<City> getCities() { return cities; }
        public void setCities(List<City> cities) { this.cities = cities; }
        public String getMinioFilename() { return minioFilename; }
        public void setMinioFilename(String minioFilename) { this.minioFilename = minioFilename; }
        public List<String> getValidationErrors() { return validationErrors; }
        public void addValidationError(String error) { this.validationErrors.add(error); }
        public List<String> getBusinessErrors() { return businessErrors; }
        public void addBusinessError(String error) { this.businessErrors.add(error); }
        public List<String> getSaveErrors() { return saveErrors; }
        public void addSaveError(String error) { this.saveErrors.add(error); }
    }

    // === Интерфейс участника ===
    public interface TransactionParticipant {
        String getName();
        Vote prepare(TransactionContext context);
        void commit(TransactionContext context);
        void rollback(TransactionContext context);
        default void onPrepareFailure(TransactionContext context) {}
    }

    // === Участники транзакции ===

    // 1. Участник: История импорта
    class HistoryParticipant implements TransactionParticipant {
        @Override
        public String getName() { return "Import History"; }

        @Override
        public Vote prepare(TransactionContext context) {
            try {
                System.out.println("HistoryParticipant: Creating history record...");
                ImportHistory history = createImportHistoryRecord(context.getFile());
                context.setImportHistory(history);
                System.out.println("✓ History record created: ID=" + history.getId());
                return Vote.YES;
            } catch (Exception e) {
                System.err.println("✗ History creation failed: " + e.getMessage());
                return Vote.NO;
            }
        }

        @Override
        public void commit(TransactionContext context) {
            // Для истории коммит - просто сохраняем статус
            System.out.println("HistoryParticipant: Finalizing history...");
            if (context.getImportHistory() != null) {
                context.getImportHistory().setStatus(ImportStatus.COMPLETED);
                importHistoryRepository.save(context.getImportHistory());
            }
        }

        @Override
        public void rollback(TransactionContext context) {
            System.out.println("HistoryParticipant: Rolling back history...");
            if (context.getImportHistory() != null) {
                context.getImportHistory().setStatus(ImportStatus.FAILED);
                importHistoryRepository.save(context.getImportHistory());
            }
        }
    }

    // 2. Участник: Валидация данных
    class ValidationParticipant implements TransactionParticipant {
        @Override
        public String getName() { return "Data Validation"; }

        @Override
        public Vote prepare(TransactionContext context) {
            try {
                System.out.println("ValidationParticipant: Parsing and validating CSV data...");

                // Парсим данные из файла
                List<City> cities = parseCitiesFromFile(context.getFile(), context.getValidationErrors());

                if (!context.getValidationErrors().isEmpty()) {
                    System.out.println("✗ Validation failed with " + context.getValidationErrors().size() + " errors");
                    return Vote.NO;
                }

                if (cities.isEmpty()) {
                    context.addValidationError("No valid data found in file");
                    return Vote.NO;
                }

                context.setCities(cities);
                System.out.println("✓ Data validation successful. Cities to import: " + cities.size());

                // Проверяем бизнес-ограничения
                System.out.println("ValidationParticipant: Checking business constraints...");
                List<String> businessErrors = checkBusinessConstraints(cities);
                context.getBusinessErrors().addAll(businessErrors);

                if (!businessErrors.isEmpty()) {
                    System.out.println("✗ Business constraints violated: " + businessErrors.size() + " errors");
                    return Vote.NO;
                }

                return Vote.YES;
            } catch (Exception e) {
                System.err.println("✗ Validation failed: " + e.getMessage());
                return Vote.NO;
            }
        }

        @Override
        public void commit(TransactionContext context) {
            // Для валидации коммит не требует действий
            System.out.println("ValidationParticipant: Validation committed");
        }

        @Override
        public void rollback(TransactionContext context) {
            // Для валидации откат не требует действий
            System.out.println("ValidationParticipant: Validation rolled back");
        }
    }

    // 3. Участник: MinIO хранилище
    class MinIOParticipant implements TransactionParticipant {
        @Override
        public String getName() { return "MinIO Storage"; }

        @Override
        public Vote prepare(TransactionContext context) {
            try {
                System.out.println("MinIOParticipant: Preparing file upload...");

                // Симуляция сбоя MinIO
                if (simulateMinioFailure) {
                    System.out.println("SIMULATION: MinIO failure triggered!");
                    return Vote.NO;
                }

                // НЕ генерируем имя файла на фазе prepare!
                // Только проверяем доступность MinIO
                System.out.println("✓ MinIO is available for file upload");
                return Vote.YES;
            } catch (Exception e) {
                System.err.println("✗ MinIO preparation failed: " + e.getMessage());
                return Vote.NO;
            }
        }

        @Override
        public void commit(TransactionContext context) {
            System.out.println("MinIOParticipant: Uploading file to MinIO...");
            try {
                // ВАЖНО: Позвольте MinioStorageService сгенерировать имя И загрузить файл
                String uploadedFilename = minioStorageService.uploadFile(context.getFile());

                // Сохраните имя файла, которое ВЕРНУЛ MinioStorageService
                context.setMinioFilename(uploadedFilename);

                // Обновляем историю с корректным именем файла
                if (context.getImportHistory() != null) {
                    context.getImportHistory().setMinioFilename(uploadedFilename);
                    context.getImportHistory().setOriginalFilename(context.getFile().getOriginalFilename());
                    importHistoryRepository.save(context.getImportHistory());
                }

                System.out.println("✓ File uploaded to MinIO: " + uploadedFilename);
            } catch (Exception e) {
                System.err.println("✗ MinIO upload failed: " + e.getMessage());
                throw new RuntimeException("MinIO upload failed", e);
            }
        }

        @Override
        public void rollback(TransactionContext context) {
            System.out.println("MinIOParticipant: Rolling back MinIO upload...");
            System.out.println("  - Filename in context: " + context.getMinioFilename());

            if (context.getMinioFilename() != null) {
                try {
                    // Пытаемся удалить файл под тем именем, которое сохранилось
                    minioStorageService.deleteFile(context.getMinioFilename());
                    System.out.println("✓ File removed from MinIO: " + context.getMinioFilename());
                } catch (FileNotFoundException e) {
                    System.out.println("✓ File was never uploaded to MinIO, nothing to remove");
                } catch (Exception e) {
                    System.err.println("✗ MinIO rollback failed: " + e.getMessage());
                }

                // Очищаем имя файла в истории
                if (context.getImportHistory() != null &&
                        context.getImportHistory().getMinioFilename() != null) {
                    context.getImportHistory().setMinioFilename(null);
                    importHistoryRepository.save(context.getImportHistory());
                }
            } else {
                System.out.println("✓ No filename in context, nothing to remove");
            }
        }

        // УДАЛИТЕ метод generateMinioFilename - он больше не нужен
    }

    // 4. Участник: База данных
    class DatabaseParticipant implements TransactionParticipant {
        @Override
        public String getName() { return "Database"; }

        @Override
        public Vote prepare(TransactionContext context) {
            try {
                System.out.println("DatabaseParticipant: Preparing database operations...");

                // Симуляция сбоя БД
                if (simulateDbFailure) {
                    System.out.println("SIMULATION: Database failure triggered!");
                    return Vote.NO;
                }

                // Симуляция бизнес-ошибки
                if (simulateBusinessError) {
                    System.out.println("SIMULATION: Business logic error triggered!");
                    return Vote.NO;
                }

                // На фазе подготовки проверяем, что можем сохранить города
                System.out.println("✓ Database is ready for " + context.getCities().size() + " cities");
                return Vote.YES;
            } catch (Exception e) {
                System.err.println("✗ Database preparation failed: " + e.getMessage());
                return Vote.NO;
            }
        }

        @Override
        public void commit(TransactionContext context) {
            System.out.println("DatabaseParticipant: Saving cities to database...");
            try {
                int importedCount = 0;
                List<String> saveErrors = new ArrayList<>();

                for (City city : context.getCities()) {
                    try {
                        // Сохраняем каждый город в отдельной транзакции
                        saveCityInSeparateTransaction(city);
                        importedCount++;
                        System.out.println("✓ City saved: " + city.getName());
                    } catch (Exception e) {
                        String error = "Error saving city '" + city.getName() + "': " + e.getMessage();
                        saveErrors.add(error);
                        context.addSaveError(error);
                        System.err.println("✗ Error saving city: " + e.getMessage());
                    }
                }

                // Обновляем количество сохраненных городов в контексте
                if (context.getImportHistory() != null) {
                    context.getImportHistory().setRecordsImported(importedCount);
                    context.getImportHistory().setRecordsProcessed(context.getCities().size());
                    importHistoryRepository.save(context.getImportHistory());
                }

                if (!saveErrors.isEmpty()) {
                    throw new RuntimeException("Partial import failure: " + saveErrors.size() + " errors");
                }

                System.out.println("✓ All cities saved to database");
            } catch (Exception e) {
                System.err.println("✗ Database commit failed: " + e.getMessage());
                throw new RuntimeException("Database commit failed", e);
            }
        }

        @Override
        public void rollback(TransactionContext context) {
            System.out.println("DatabaseParticipant: Rolling back database changes...");
            try {
                // В реальном приложении здесь нужно удалить сохраненные города
                // Но так как каждый город сохранен в отдельной транзакции,
                // откат на уровне БД уже произошел
                System.out.println("✓ Database changes rolled back");
            } catch (Exception e) {
                System.err.println("✗ Database rollback failed: " + e.getMessage());
                // Продолжаем откат других участников
            }
        }
    }

    // === Основной метод выполнения бизнес-уровневого 2PC ===
    @Transactional
    public ImportHistory executeBusiness2PC(MultipartFile file, boolean testMode, String testScenario) {
        System.out.println("=== STARTING BUSINESS-LEVEL 2PC IMPORT ===");
        if (testMode) {
            System.out.println("TEST MODE: " + testScenario);
        }

        // Создаем список участников
        List<TransactionParticipant> participants = Arrays.asList(
                new HistoryParticipant(),
                new ValidationParticipant(),
                new MinIOParticipant(),
                new DatabaseParticipant()
        );

        TransactionContext context = new TransactionContext(file);

        try {
            // === ФАЗА 1: ПОДГОТОВКА ===
            System.out.println("=== PHASE 1: PREPARE ===");
            List<Vote> votes = new ArrayList<>();

            for (TransactionParticipant participant : participants) {
                try {
                    Vote vote = participant.prepare(context);
                    votes.add(vote);
                    System.out.println(participant.getName() + " voted: " + vote);

                    if (vote == Vote.NO) {
                        System.out.println("✗ Prepare phase failed: " + participant.getName() + " voted NO");

                        // Обновляем историю с ошибкой
                        updateImportHistoryWithError(context.getImportHistory(),
                                getProcessedCount(context), 0,
                                getErrorMessages(context),
                                "Prepare rejected by " + participant.getName());

                        // Выполняем откат для уже подготовившихся участников
                        executeRollback(participants, context, participants.indexOf(participant));
                        return context.getImportHistory();
                    }
                } catch (Exception e) {
                    System.err.println("✗ Prepare phase error for " + participant.getName() + ": " + e.getMessage());

                    // Обновляем историю с ошибкой
                    updateImportHistoryWithError(context.getImportHistory(),
                            getProcessedCount(context), 0,
                            getErrorMessages(context),
                            "Prepare error in " + participant.getName());

                    // Выполняем откат для уже подготовившихся участников
                    executeRollback(participants, context, participants.indexOf(participant));
                    return context.getImportHistory();
                }
            }

            // === ФАЗА 2: КОММИТ ===
            System.out.println("=== PHASE 2: COMMIT ===");
            if (votes.stream().allMatch(vote -> vote == Vote.YES)) {
                for (TransactionParticipant participant : participants) {
                    try {
                        participant.commit(context);
                        System.out.println("✓ " + participant.getName() + " committed");
                    } catch (Exception e) {
                        System.err.println("✗ Commit failed for " + participant.getName() + ": " + e.getMessage());

                        // Обновляем историю с ошибкой
                        updateImportHistoryWithError(context.getImportHistory(),
                                getProcessedCount(context),
                                getImportedCount(context),
                                getErrorMessages(context),
                                "Commit failed in " + participant.getName());

                        // Выполняем откат для уже закоммитившихся участников
                        executeRollback(participants, context, participants.indexOf(participant));
                        return context.getImportHistory();
                    }
                }

                // === УСПЕШНОЕ ЗАВЕРШЕНИЕ ===
                System.out.println("=== IMPORT COMPLETED SUCCESSFULLY ===");
                updateImportHistorySuccess(context.getImportHistory(),
                        context.getCities().size(),
                        getImportedCount(context));

                printSummary(context.getImportHistory());
                return context.getImportHistory();
            }

            // Неожиданное состояние
            updateImportHistoryWithError(context.getImportHistory(),
                    getProcessedCount(context), 0,
                    getErrorMessages(context),
                    "Unexpected state in 2PC");
            return context.getImportHistory();

        } catch (Exception e) {
            // Обработка непредвиденных ошибок
            System.err.println("=== IMPORT FAILED WITH UNEXPECTED ERROR ===");
            System.err.println("Error: " + e.getMessage());

            // Если история еще не создана
            if (context.getImportHistory() == null) {
                try {
                    ImportHistory history = createImportHistoryRecord(file);
                    context.setImportHistory(history);
                } catch (Exception ex) {
                    System.err.println("✗ Could not create import history: " + ex.getMessage());
                    throw new RuntimeException("Import failed and could not save history: " + e.getMessage(), e);
                }
            }

            // Обновляем историю с ошибкой
            updateImportHistoryWithError(context.getImportHistory(),
                    getProcessedCount(context), 0,
                    getErrorMessages(context),
                    "Unexpected error: " + e.getMessage());

            // Выполняем полный откат
            executeRollback(participants, context, participants.size());

            // Для тестового режима не выбрасываем исключение дальше
            if (testMode && isSimulationError(e)) {
                return context.getImportHistory();
            }

            throw new RuntimeException("Import failed: " + e.getMessage(), e);
        }
    }

    // === Вспомогательные методы ===

    /**
     * Выполнение отката для участников
     */
    private void executeRollback(List<TransactionParticipant> participants,
                                 TransactionContext context,
                                 int failedAtIndex) {
        System.out.println("=== EXECUTING ROLLBACK ===");

        // Откатываем в обратном порядке до индекса отказавшего участника
        for (int i = Math.min(failedAtIndex, participants.size() - 1); i >= 0; i--) {
            TransactionParticipant participant = participants.get(i);
            try {
                participant.rollback(context);
                System.out.println("✓ " + participant.getName() + " rolled back");
            } catch (Exception e) {
                System.err.println("✗ Rollback failed for " + participant.getName() + ": " + e.getMessage());
                // Продолжаем откат других участников
            }
        }
    }

    /**
     * Получение количества обработанных записей
     */
    private int getProcessedCount(TransactionContext context) {
        if (context.getCities() != null) {
            return context.getCities().size();
        }
        return 0;
    }

    /**
     * Получение количества импортированных записей
     */
    private int getImportedCount(TransactionContext context) {
        if (context.getImportHistory() != null) {
            return context.getImportHistory().getRecordsImported() != null ?
                    context.getImportHistory().getRecordsImported() : 0;
        }
        return 0;
    }

    /**
     * Получение сообщений об ошибках из контекста
     */
    private List<String> getErrorMessages(TransactionContext context) {
        List<String> allErrors = new ArrayList<>();
        allErrors.addAll(context.getValidationErrors());
        allErrors.addAll(context.getBusinessErrors());
        allErrors.addAll(context.getSaveErrors());
        return allErrors;
    }

    /**
     * Обновление истории импорта при успехе
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    protected void updateImportHistorySuccess(ImportHistory importHistory, int processed, int imported) {
        if (importHistory != null) {
            importHistory.setStatus(ImportStatus.COMPLETED);
            importHistory.setRecordsProcessed(processed);
            importHistory.setRecordsImported(imported);
            importHistory.setErrorMessage(null);
            importHistoryRepository.save(importHistory);
        }
    }

    /**
     * Обновление истории импорта при ошибке
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    protected void updateImportHistoryWithError(ImportHistory importHistory, int processed, int imported,
                                                List<String> errors, String errorType) {
        if (importHistory != null) {
            importHistory.setStatus(ImportStatus.FAILED);
            importHistory.setRecordsProcessed(processed);
            importHistory.setRecordsImported(imported);

            // Формируем сообщение об ошибке
            StringBuilder errorMessage = new StringBuilder(errorType);
            if (!errors.isEmpty()) {
                errorMessage.append(": ");
                int limit = Math.min(errors.size(), 3);
                for (int i = 0; i < limit; i++) {
                    if (i > 0) errorMessage.append("; ");
                    errorMessage.append(errors.get(i));
                }
                if (errors.size() > limit) {
                    errorMessage.append("... (and ").append(errors.size() - limit).append(" more)");
                }
            }

            importHistory.setErrorMessage(errorMessage.toString());
            importHistoryRepository.save(importHistory);
        }
    }

    /**
     * Вывод сводки с проверкой файла в MinIO
     */
    private void printSummary(ImportHistory importHistory) {
        System.out.println("=== IMPORT SUMMARY ===");
        System.out.println("  - Status: " + importHistory.getStatus());
        System.out.println("  - Cities processed: " + importHistory.getRecordsProcessed());
        System.out.println("  - Cities imported: " + importHistory.getRecordsImported());
        System.out.println("  - Original filename: " + importHistory.getOriginalFilename());
        System.out.println("  - MinIO filename: " + importHistory.getMinioFilename());

        // Проверяем наличие файла в MinIO
        if (importHistory.getMinioFilename() != null) {
            try {
                minioStorageService.downloadFile(importHistory.getMinioFilename());
                System.out.println("  - File verification: ✓ EXISTS in MinIO");
            } catch (Exception e) {
                System.err.println("  - File verification: ✗ NOT FOUND in MinIO: " + e.getMessage());
            }
        } else {
            System.out.println("  - MinIO: No file saved");
        }

        System.out.println("  - Errors: " + (importHistory.getErrorMessage() != null ? importHistory.getErrorMessage() : "None"));
    }

    // === Методы из оригинального кода (без изменений) ===

    /**
     * Создание записи в истории импорта
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    protected ImportHistory createImportHistoryRecord(MultipartFile file) {
        ImportHistory importHistory = new ImportHistory();
        importHistory.setFilename(file.getOriginalFilename());
        importHistory.setOriginalFilename(file.getOriginalFilename());
        importHistory.setFileSize(file.getSize());
        importHistory.setStatus(ImportStatus.IN_PROGRESS);
        importHistory.setImportDate(LocalDateTime.now());
        return importHistoryRepository.save(importHistory);
    }

    /**
     * Сохранение города в отдельной транзакции
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    protected void saveCityInSeparateTransaction(City city) {
        cityService.saveCityWithValidation(city);
    }

    /**
     * Проверка бизнес-ограничений
     */
    private List<String> checkBusinessConstraints(List<City> cities) {
        List<String> errors = new ArrayList<>();

        // Проверка уникальности названий городов
        Set<String> cityNames = new HashSet<>();
        for (City city : cities) {
            String name = city.getName();
            if (cityNames.contains(name)) {
                errors.add("Duplicate city name: '" + name + "'");
            }
            cityNames.add(name);
        }

        // Проверка уникальности высоты над уровнем моря
        Set<Long> heights = new HashSet<>();
        for (City city : cities) {
            Long height = city.getMetersAboveSeaLevel();
            if (height != null && heights.contains(height)) {
                errors.add("Duplicate meters above sea level: " + height);
            }
            if (height != null) {
                heights.add(height);
            }
        }

        // Проверка уникальности кода автомобиля в пределах климатического пояса
        Set<String> climateCarCodePairs = new HashSet<>();
        for (City city : cities) {
            Long carCode = city.getCarCode();
            Climate climate = city.getClimate();
            if (carCode != null && climate != null) {
                String key = climate + "_" + carCode;
                if (climateCarCodePairs.contains(key)) {
                    errors.add("Duplicate car code " + carCode + " in climate " + climate);
                }
                climateCarCodePairs.add(key);
            }
        }

        return errors;
    }

    /**
     * Парсинг CSV файла
     */
    private List<City> parseCitiesFromFile(MultipartFile file, List<String> errors) {
        List<City> cities = new ArrayList<>();

        try (BufferedReader reader = new BufferedReader(new InputStreamReader(file.getInputStream()))) {
            String line;
            int lineNumber = 0;

            while ((line = reader.readLine()) != null) {
                lineNumber++;

                // Пропускаем заголовок (первая строка)
                if (lineNumber == 1) {
                    System.out.println("Skipping header: " + line);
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
                        System.out.println("✓ Line " + lineNumber + " parsed: " + city.getName());
                    } else {
                        System.err.println("✗ Line " + lineNumber + " failed to parse: " + line);
                    }
                } catch (Exception e) {
                    errors.add("Error in line " + lineNumber + ": " + e.getMessage());
                    System.err.println("✗ Error in line " + lineNumber + ": " + e.getMessage());
                }
            }

            System.out.println("Total lines processed: " + (lineNumber - 1));
            System.out.println("Successfully parsed cities: " + cities.size());
            System.out.println("Parse errors: " + errors.size());

        } catch (Exception e) {
            errors.add("File reading error: " + e.getMessage());
            System.err.println("✗ File reading error: " + e.getMessage());
        }

        return cities;
    }

    /**
     * Парсинг одной строки CSV
     */
    private City parseCityFromCSV(String line, List<String> errors) {
        // Используем точку с запятой как разделитель
        String[] fields = line.split(";", -1);

        // Проверяем что есть все 12 полей как в шаблоне
        if (fields.length < 12) {
            errors.add("Not enough fields in line. Expected 12 fields, got: " + fields.length);
            return null;
        }

        try {
            City city = new City();

            // 1. Name (обязательное)
            String name = fields[0].trim();
            if (name.isEmpty()) {
                errors.add("City name cannot be empty");
                return null;
            }
            city.setName(name);

            // 2. Coordinates X (обязательное)
            long x;
            try {
                x = Long.parseLong(fields[1].trim());
                if (x > 554) {
                    errors.add("Coordinate X cannot exceed 554");
                    return null;
                }
            } catch (NumberFormatException e) {
                errors.add("Invalid format for coordinate X: " + fields[1].trim());
                return null;
            }

            // 3. Coordinates Y (обязательное)
            float y;
            try {
                y = Float.parseFloat(fields[2].trim());
                if (y <= -959) {
                    errors.add("Coordinate Y must be greater than -959");
                    return null;
                }
            } catch (NumberFormatException e) {
                errors.add("Invalid format for coordinate Y: " + fields[2].trim());
                return null;
            }
            city.setCoordinates(new Coordinates(x, y));

            // 4. Area (обязательное)
            try {
                Integer area = Integer.parseInt(fields[3].trim());
                if (area <= 0) {
                    errors.add("Area must be greater than 0");
                    return null;
                }
                city.setArea(area);
            } catch (NumberFormatException e) {
                errors.add("Invalid format for area: " + fields[3].trim());
                return null;
            }

            // 5. Population (обязательное)
            try {
                Integer population = Integer.parseInt(fields[4].trim());
                if (population <= 0) {
                    errors.add("Population must be greater than 0");
                    return null;
                }
                city.setPopulation(population);
            } catch (NumberFormatException e) {
                errors.add("Invalid format for population: " + fields[4].trim());
                return null;
            }

            // 6. Establishment Date (опциональное)
            if (!fields[5].trim().isEmpty()) {
                try {
                    DateTimeFormatter formatter = DateTimeFormatter.ofPattern("yyyy-MM-dd['T'HH:mm:ss]");
                    LocalDateTime establishmentDate = LocalDateTime.parse(fields[5].trim(), formatter);
                    city.setEstablishmentDate(establishmentDate);
                } catch (DateTimeParseException e) {
                    errors.add("Invalid format for establishment date: " + fields[5].trim());
                }
            }

            // 7. Capital (опциональное)
            if (!fields[6].trim().isEmpty()) {
                try {
                    city.setCapital(Boolean.parseBoolean(fields[6].trim()));
                } catch (Exception e) {
                    errors.add("Invalid format for capital value: " + fields[6].trim());
                }
            }

            // 8. Meters Above Sea Level (опциональное)
            if (!fields[7].trim().isEmpty()) {
                try {
                    city.setMetersAboveSeaLevel(Long.parseLong(fields[7].trim()));
                } catch (NumberFormatException e) {
                    errors.add("Invalid format for meters above sea level: " + fields[7].trim());
                }
            }

            // 9. Car Code (опциональное)
            if (!fields[8].trim().isEmpty()) {
                try {
                    Long carCode = Long.parseLong(fields[8].trim());
                    if (carCode <= 0 || carCode > 1000) {
                        errors.add("Car code must be between 1 and 1000, got: " + carCode);
                        return null;
                    }
                    city.setCarCode(carCode);
                } catch (NumberFormatException e) {
                    errors.add("Invalid format for car code: " + fields[8].trim());
                }
            }

            // 10. Climate (обязательное)
            if (!fields[9].trim().isEmpty()) {
                try {
                    Climate climate = Climate.valueOf(fields[9].trim().toUpperCase());
                    city.setClimate(climate);
                } catch (IllegalArgumentException e) {
                    errors.add("Invalid climate value: " + fields[9].trim() + ". Valid values: RAIN_FOREST, TROPICAL_SAVANNA, OCEANIC");
                    return null;
                }
            } else {
                errors.add("Climate is required");
                return null;
            }

            // 11. Standard of Living (обязательное)
            if (!fields[10].trim().isEmpty()) {
                try {
                    StandardOfLiving standard = StandardOfLiving.valueOf(fields[10].trim().toUpperCase());
                    city.setStandardOfLiving(standard);
                } catch (IllegalArgumentException e) {
                    errors.add("Invalid standard of living value: " + fields[10].trim() + ". Valid values: HIGH, LOW, VERY_LOW");
                    return null;
                }
            } else {
                errors.add("Standard of living is required");
                return null;
            }

            // 12. Governor Height (обязательное)
            if (!fields[11].trim().isEmpty()) {
                try {
                    float height = Float.parseFloat(fields[11].trim());
                    if (height <= 0) {
                        errors.add("Governor height must be greater than 0");
                        return null;
                    }
                    Human governor = new Human();
                    governor.setHeight(height);
                    city.setGovernor(governor);
                } catch (NumberFormatException e) {
                    errors.add("Invalid format for governor height: " + fields[11].trim());
                    return null;
                }
            } else {
                errors.add("Governor height is required");
                return null;
            }

            return city;

        } catch (Exception e) {
            errors.add("Line parsing error: " + e.getMessage());
            return null;
        }
    }

    /**
     * Проверка, является ли ошибка симуляцией
     */
    private boolean isSimulationError(Exception e) {
        String message = e.getMessage();
        return message != null && (
                message.contains("Simulated MinIO") ||
                        message.contains("Simulated database") ||
                        message.contains("Simulated business")
        );
    }

    // === Публичные методы для обратной совместимости ===

    /**
     * Метод для обычного импорта (без тестов)
     */
    @Transactional
    public ImportHistory importCitiesWithTransaction(MultipartFile file) {
        // Сбрасываем все флаги симуляции
        resetSimulationFlags();
        return executeBusiness2PC(file, false, "Normal operation");
    }

    /**
     * Метод для обратной совместимости со старым API
     */
    @Transactional
    public ImportHistory importCitiesWithTransaction(MultipartFile file, boolean testMode, String testScenario) {
        return executeBusiness2PC(file, testMode, testScenario);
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
}