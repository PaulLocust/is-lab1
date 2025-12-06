package com.example.citymanagement.repository;

import com.example.citymanagement.model.City;
import com.example.citymanagement.model.Climate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CityRepository extends JpaRepository<City, Long> {

    @Query("SELECT c FROM City c WHERE c.name LIKE %:name%")
    Page<City> findByNameContaining(@Param("name") String name, Pageable pageable);

    @Query(value = "SELECT get_average_meters_above_sea_level()", nativeQuery = true)
    Double getAverageMetersAboveSeaLevel();

    @Query(value = "SELECT car_code FROM get_unique_car_codes()", nativeQuery = true)
    List<Long> getUniqueCarCodes();

    @Query(value = "SELECT calculate_distance_to_max_area_city()", nativeQuery = true)
    Double calculateDistanceToMaxAreaCity();

    @Query(value = "SELECT calculate_distance_to_max_population_city()", nativeQuery = true)
    Double calculateDistanceToMaxPopulationCity();

    @Query(value = "SELECT delete_cities_by_climate(?1)", nativeQuery = true)
    Integer deleteCitiesByClimateFunction(String climate);

    // 1. Уникальность названий городов (работает)
    boolean existsByNameIgnoreCase(String name);
    boolean existsByNameIgnoreCaseAndIdNot(String name, Long id);

    // 2. Губернатор может управлять только одним городом - ИСПРАВЛЕННЫЙ СИНТАКСИС
    @Query("SELECT CASE WHEN COUNT(c) > 0 THEN true ELSE false END FROM City c WHERE c.governor.id = :governorId")
    boolean existsByGovernorId(@Param("governorId") Long governorId);

    @Query("SELECT CASE WHEN COUNT(c) > 0 THEN true ELSE false END FROM City c WHERE c.governor.id = :governorId AND c.id != :id")
    boolean existsByGovernorIdAndIdNot(@Param("governorId") Long governorId, @Param("id") Long id);

    // 3. Коды автомобилей уникальны в пределах климатического пояса - ИСПРАВЛЕННЫЙ СИНТАКСИС
    @Query("SELECT CASE WHEN COUNT(c) > 0 THEN true ELSE false END FROM City c WHERE c.carCode = :carCode AND c.climate = :climate")
    boolean existsByCarCodeAndClimate(@Param("carCode") Long carCode, @Param("climate") Climate climate);

    @Query("SELECT CASE WHEN COUNT(c) > 0 THEN true ELSE false END FROM City c WHERE c.carCode = :carCode AND c.climate = :climate AND c.id != :id")
    boolean existsByCarCodeAndClimateAndIdNot(@Param("carCode") Long carCode, @Param("climate") Climate climate, @Param("id") Long id);

    // 4. Уникальная высота города над уровнем моря (работает)
    boolean existsByMetersAboveSeaLevel(Long metersAboveSeaLevel);
    boolean existsByMetersAboveSeaLevelAndIdNot(Long metersAboveSeaLevel, Long id);
}