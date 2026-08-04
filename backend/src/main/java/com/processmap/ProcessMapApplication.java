package com.processmap;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** Starts the Process Map backend. */
@SpringBootApplication
@MapperScan({
        "com.processmap.auth.mapper",
        "com.processmap.project.mapper",
        "com.processmap.workspace.mapper",
        "com.processmap.event"
})
public class ProcessMapApplication {
    /** Creates the application entry point. */
    public ProcessMapApplication() {
        // 1. Keep an explicit documented constructor for the application root.
    }

    /**
     * Boots the Spring application.
     * @param args command-line arguments
     */
    public static void main(String[] args) {
        // 1. Delegate the application lifecycle to Spring Boot.
        SpringApplication.run(ProcessMapApplication.class, args);
    }
}
