package com.example.citymanagement.service;

import org.springframework.stereotype.Service;
import java.util.concurrent.atomic.AtomicInteger;

@Service
public class CacheLoggingService {
    private boolean loggingEnabled = false;
    private final AtomicInteger cacheHits = new AtomicInteger(0);
    private final AtomicInteger cacheMisses = new AtomicInteger(0);

    public void enableLogging() {
        loggingEnabled = true;
        cacheHits.set(0);
        cacheMisses.set(0);
        System.out.println("=== КЭШ ЛОГИРОВАНИЕ ВКЛЮЧЕНО ===");
    }

    public void disableLogging() {
        loggingEnabled = false;
        System.out.println("=== КЭШ ЛОГИРОВАНИЕ ВЫКЛЮЧЕНО ===");
    }

    public void recordCacheHit() {
        if (loggingEnabled) {
            cacheHits.incrementAndGet();
        }
    }

    public void recordCacheMiss() {
        if (loggingEnabled) {
            cacheMisses.incrementAndGet();
        }
    }

    public String getStatistics() {
        if (!loggingEnabled) {
            return "Логирование выключено";
        }

        int hits = cacheHits.get();
        int misses = cacheMisses.get();
        int total = hits + misses;
        double ratio = total > 0 ? (double) hits / total * 100 : 0;

        return String.format(
                "Статистика кэша: Попаданий=%d, Промахов=%d, Всего=%d, Эффективность=%.1f%%",
                hits, misses, total, ratio
        );
    }

    public boolean isLoggingEnabled() {
        return loggingEnabled;
    }
}