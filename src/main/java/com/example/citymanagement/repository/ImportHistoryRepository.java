package com.example.citymanagement.repository;

import com.example.citymanagement.model.ImportHistory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

@Repository
public interface ImportHistoryRepository extends JpaRepository<ImportHistory, Long> {

    @Query("SELECT ih FROM ImportHistory ih ORDER BY ih.importDate DESC")
    Page<ImportHistory> findAllByOrderByImportDateDesc(Pageable pageable);
}