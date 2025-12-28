package com.example.citymanagement.aspect;

import com.example.citymanagement.service.CacheLoggingService;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

@Aspect
@Component
public class CacheMonitoringAspect {

    @Autowired
    private CacheLoggingService cacheLoggingService;

    @Around("execution(* com.example.citymanagement.repository.CityRepository.findById(..)) || " +
            "execution(* com.example.citymanagement.repository.CityRepository.findAll(..)) || " +
            "execution(* com.example.citymanagement.repository.CityRepository.findByNameContaining(..))")
    public Object monitorRepositoryAccess(ProceedingJoinPoint joinPoint) throws Throwable {
        long startTime = System.currentTimeMillis();

        try {
            Object result = joinPoint.proceed();
            long executionTime = System.currentTimeMillis() - startTime;

            if (cacheLoggingService.isLoggingEnabled()) {
                // быстрое выполнение = cache hit, медленное = miss
                if (executionTime < 10) {
                    cacheLoggingService.recordCacheHit();
                    System.out.println("[AOP] Cache HIT: " + joinPoint.getSignature().getName() +
                            " (" + executionTime + "ms)");
                } else {
                    cacheLoggingService.recordCacheMiss();
                    System.out.println("[AOP] Cache MISS: " + joinPoint.getSignature().getName() +
                            " (" + executionTime + "ms)");
                }
            }

            return result;
        } catch (Exception e) {
            if (cacheLoggingService.isLoggingEnabled()) {
                cacheLoggingService.recordCacheMiss();
                System.out.println("[AOP] Cache MISS (error): " + joinPoint.getSignature().getName());
            }
            throw e;
        }
    }

    @Around("execution(* com.example.citymanagement.service.CityService.saveCity(..)) || " +
            "execution(* com.example.citymanagement.service.CityService.saveCityWithValidation(..)) || " +
            "execution(* com.example.citymanagement.service.CityService.deleteCity(..))")
    public Object monitorWriteOperations(ProceedingJoinPoint joinPoint) throws Throwable {
        if (cacheLoggingService.isLoggingEnabled()) {
            System.out.println("[AOP] Write operation: " + joinPoint.getSignature().getName());
            cacheLoggingService.recordCacheMiss(); // Запись инвалидирует кэш
        }
        return joinPoint.proceed();
    }
}