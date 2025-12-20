package com.example.citymanagement.service;

import com.example.citymanagement.model.City;
import com.example.citymanagement.model.Climate;
import com.example.citymanagement.model.Human;
import com.example.citymanagement.repository.CityRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Service
@Transactional(isolation = Isolation.SERIALIZABLE) // Для того, чтобы города с одинаковым именем не создавались в многопоточке
public class CityService {

    @Autowired
    private CityRepository cityRepository;

    @Autowired
    private HumanService humanService;

    @Autowired
    private SimpMessagingTemplate messagingTemplate;

    public List<City> getAllCities() {
        return cityRepository.findAll();
    }

    public Page<City> getCitiesPage(int page, int size, String sortBy, String sortDir) {
        Sort sort = sortDir.equalsIgnoreCase("desc") ?
                Sort.by(sortBy).descending() : Sort.by(sortBy).ascending();
        Pageable pageable = PageRequest.of(page, size, sort);
        return cityRepository.findAll(pageable);
    }

    public Page<City> searchCities(String name, int page, int size, String sortBy, String sortDir) {
        Sort sort = sortDir.equalsIgnoreCase("desc") ?
                Sort.by(sortBy).descending() : Sort.by(sortBy).ascending();
        Pageable pageable = PageRequest.of(page, size, sort);

        return cityRepository.findByNameContaining(name, pageable);
    }

    public Optional<City> getCityById(Long id) {
        return cityRepository.findById(id);
    }

    // Старый метод saveCity (без проверок уникальности) - оставь для обратной совместимости
    public City saveCity(City city) {
        // Обработка губернатора - загружаем полный объект из базы по ID
        if (city.getGovernor() != null && city.getGovernor().getId() != null) {
            Human governor = humanService.getHumanById(city.getGovernor().getId())
                    .orElseThrow(() -> new RuntimeException("Губернатор с ID " + city.getGovernor().getId() + " не найден"));
            city.setGovernor(governor);
        } else if (city.getGovernor() != null && city.getGovernor().getId() == null) {
            // Если передан новый губернатор без ID - сохраняем его
            Human savedGovernor = humanService.saveHuman(city.getGovernor());
            city.setGovernor(savedGovernor);
        } else {
            // Если губернатор null - сбрасываем
            city.setGovernor(null);
        }

        City savedCity = cityRepository.save(city);


        notifyCityUpdate("city_updated");
        return savedCity;
    }

    public City saveCityWithValidation(City city) {
        Long cityId = city.getId();
        boolean isNew = cityId == null;

        // Проверка уникальности названия города
        if (isNew) {
            if (cityRepository.existsByNameIgnoreCase(city.getName())) {
                throw new RuntimeException("Город с названием '" + city.getName() + "' уже существует");
            }
        } else {
            if (cityRepository.existsByNameIgnoreCaseAndIdNot(city.getName(), cityId)) {
                throw new RuntimeException("Город с названием '" + city.getName() + "' уже существует");
            }
        }

        // Проверка что губернатор не управляет другим городом
        if (city.getGovernor() != null && city.getGovernor().getId() != null) {
            Long governorId = city.getGovernor().getId();

            if (isNew) {
                // Для нового города: проверяем, что губернатор не управляет ЛЮБЫМ другим городом
                if (cityRepository.existsByGovernorId(governorId)) {
                    throw new RuntimeException("Этот губернатор уже управляет другим городом");
                }
            } else {
                // Для существующего города: проверяем, что губернатор не управляет другим городом (кроме текущего)
                if (cityRepository.existsByGovernorIdAndIdNot(governorId, cityId)) {
                    throw new RuntimeException("Этот губернатор уже управляет другим городом");
                }
            }
        }

        // Проверка уникальности кода автомобиля в климатическом поясе
        if (city.getCarCode() != null && city.getClimate() != null) {
            if (isNew) {
                if (cityRepository.existsByCarCodeAndClimate(city.getCarCode(), city.getClimate())) {
                    throw new RuntimeException("Код автомобиля " + city.getCarCode() +
                            " уже используется в климатическом поясе " + city.getClimate());
                }
            } else {
                if (cityRepository.existsByCarCodeAndClimateAndIdNot(city.getCarCode(), city.getClimate(), cityId)) {
                    throw new RuntimeException("Код автомобиля " + city.getCarCode() +
                            " уже используется в климатическом поясе " + city.getClimate());
                }
            }
        }

        // Проверка уникальности высоты над уровнем моря
        if (city.getMetersAboveSeaLevel() != null) {
            if (isNew) {
                if (cityRepository.existsByMetersAboveSeaLevel(city.getMetersAboveSeaLevel())) {
                    throw new RuntimeException("Высота над уровнем моря " +
                            city.getMetersAboveSeaLevel() + " уже используется другим городом");
                }
            } else {
                if (cityRepository.existsByMetersAboveSeaLevelAndIdNot(city.getMetersAboveSeaLevel(), cityId)) {
                    throw new RuntimeException("Высота над уровнем моря " +
                            city.getMetersAboveSeaLevel() + " уже используется другим городом");
                }
            }
        }

        return saveCity(city);
    }

    // Вспомогательные методы для проверки уникальности
    private boolean isCityNameUnique(String name, Long id) {
        if (id != null) {
            return !cityRepository.existsByNameIgnoreCaseAndIdNot(name, id);
        }
        return !cityRepository.existsByNameIgnoreCase(name);
    }

    public void deleteCity(Long id) {
        if (!cityRepository.existsById(id)) {
            throw new RuntimeException("City with ID " + id + " not found");
        }

        cityRepository.deleteById(id);
        notifyCityUpdate("city_updated");
    }

    public boolean existsById(Long id) {
        return cityRepository.existsById(id);
    }

    // Special operations using database functions
    public long deleteCitiesByClimate(Climate climate) {
        Integer deletedCount = cityRepository.deleteCitiesByClimateFunction(climate.toString());
        notifyCityUpdate("city_updated");
        return deletedCount != null ? deletedCount : 0;
    }

    public Double getAverageMetersAboveSeaLevel() {
        return cityRepository.getAverageMetersAboveSeaLevel();
    }

    public List<Long> getUniqueCarCodes() {
        return cityRepository.getUniqueCarCodes();
    }

    public double calculateDistanceToCityWithMaxArea() {
        Double distance = cityRepository.calculateDistanceToMaxAreaCity();
        return distance != null ? distance : 0.0;
    }

    public double calculateDistanceFromOriginToCityWithMaxPopulation() {
        Double distance = cityRepository.calculateDistanceToMaxPopulationCity();
        return distance != null ? distance : 0.0;
    }

    private void notifyCityUpdate(String message) {
        messagingTemplate.convertAndSend("/topic/city-updates", message);
    }

    public List<Human> getAllHumans() {
        return humanService.getAllHumans();
    }
}