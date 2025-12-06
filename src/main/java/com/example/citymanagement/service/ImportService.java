package com.example.citymanagement.service;

import com.example.citymanagement.model.*;
import com.example.citymanagement.repository.ImportHistoryRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;

@Service
@Transactional
public class ImportService {

    @Autowired
    private CityService cityService;

    @Autowired
    private ImportHistoryRepository importHistoryRepository;

    @Transactional(isolation = Isolation.SERIALIZABLE)
    public ImportHistory importCitiesFromCSV(MultipartFile file) {
        System.out.println("=== НАЧАЛО ИМПОРТА ===");
        System.out.println("Файл: " + file.getOriginalFilename() + ", размер: " + file.getSize());

        ImportHistory importHistory = new ImportHistory(file.getOriginalFilename());
        importHistory.setStatus(ImportStatus.IN_PROGRESS);
        importHistory = importHistoryRepository.save(importHistory);

        List<String> errors = new ArrayList<>();
        int processed = 0;
        int imported = 0;

        try (BufferedReader reader = new BufferedReader(new InputStreamReader(file.getInputStream()))) {
            String line;
            boolean firstLine = true;
            List<City> citiesToImport = new ArrayList<>();

            System.out.println("Чтение файла...");

            while ((line = reader.readLine()) != null) {
                System.out.println("Строка " + (processed + 1) + ": " + line);

                if (firstLine) {
                    System.out.println("Пропускаем заголовок: " + line);
                    firstLine = false;
                    continue;
                }

                processed++;
                try {
                    System.out.println("Парсинг строки " + processed + "...");
                    City city = parseCityFromCSV(line, errors);
                    if (city != null) {
                        System.out.println("Успешно распарсен город: " + city.getName());
                        citiesToImport.add(city);
                    } else {
                        System.out.println("Ошибка парсинга строки " + processed);
                    }
                } catch (Exception e) {
                    String errorMsg = "Ошибка в строке " + processed + ": " + e.getMessage();
                    System.err.println(errorMsg);
                    errors.add(errorMsg);
                }
            }

            System.out.println("Всего строк обработано: " + processed);
            System.out.println("Городов для импорта: " + citiesToImport.size());
            System.out.println("Ошибок при парсинге: " + errors.size());

            // Сохранение городов в транзакции
            if (!errors.isEmpty()) {
                System.out.println("Есть ошибки парсинга, пропускаем сохранение");
            } else if (citiesToImport.isEmpty()) {
                System.out.println("Нет городов для импорта");
                errors.add("Нет данных для импорта");
            } else {
                System.out.println("Начинаем сохранение городов...");
                for (City city : citiesToImport) {
                    try {
                        System.out.println("Сохранение города: " + city.getName());
                        cityService.saveCityWithValidation(city);
                        imported++;
                        System.out.println("Город сохранен успешно");
                    } catch (Exception e) {
                        String errorMsg = "Ошибка сохранения города '" + city.getName() + "': " + e.getMessage();
                        System.err.println(errorMsg);
                        errors.add(errorMsg);
                    }
                }
            }

            // Обновление статуса импорта
            if (errors.isEmpty()) {
                System.out.println("Импорт завершен успешно!");
                importHistory.setStatus(ImportStatus.COMPLETED);
            } else {
                System.out.println("Импорт завершен с ошибками: " + errors.size());
                importHistory.setStatus(ImportStatus.FAILED);
                importHistory.setErrorMessage(String.join("; ", errors.subList(0, Math.min(errors.size(), 3))));
            }

        } catch (Exception e) {
            System.err.println("Критическая ошибка чтения файла: " + e.getMessage());
            e.printStackTrace();
            importHistory.setStatus(ImportStatus.FAILED);
            importHistory.setErrorMessage("Ошибка чтения файла: " + e.getMessage());
        }

        importHistory.setRecordsProcessed(processed);
        importHistory.setRecordsImported(imported);

        System.out.println("=== РЕЗУЛЬТАТ ИМПОРТА ===");
        System.out.println("Обработано: " + processed);
        System.out.println("Импортировано: " + imported);
        System.out.println("Статус: " + importHistory.getStatus());
        System.out.println("Ошибки: " + importHistory.getErrorMessage());
        System.out.println("=== КОНЕЦ ИМПОРТА ===\n");

        return importHistoryRepository.save(importHistory);
    }

    private City parseCityFromCSV(String line, List<String> errors) {
        // Используем точку с запятой как разделитель
        String[] fields = line.split(";", -1);

        // Проверяем что есть все 12 полей как в шаблоне
        if (fields.length < 12) {
            errors.add("Недостаточно полей в строке. Ожидается 12 полей, получено: " + fields.length + ". Строка: " + line);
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

            // 10. Climate (ОБЯЗАТЕЛЬНОЕ по требованиям)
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

            // 11. Standard of Living (ОБЯЗАТЕЛЬНОЕ по требованиям)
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

            // 12. Governor Height (ОБЯЗАТЕЛЬНОЕ - губернатор не может быть null)
            if (!fields[11].trim().isEmpty()) {
                try {
                    float height = Float.parseFloat(fields[11].trim());
                    if (height <= 0) {
                        errors.add("Рост губернатора должен быть больше 0");
                        return null;
                    }
                    // Создаем нового губернатора с указанным ростом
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
            errors.add("Ошибка разбора строки: " + e.getMessage() + ". Строка: " + line);
            return null;
        }
    }

    public Page<ImportHistory> getAllImportHistory(Pageable pageable) {
        return importHistoryRepository.findAllByOrderByImportDateDesc(pageable);
    }

    public ImportHistory getImportHistoryById(Long id) {
        return importHistoryRepository.findById(id).orElse(null);
    }
}