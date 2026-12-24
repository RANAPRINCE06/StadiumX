package com.stadiumx;

import java.util.TimeZone;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;

/**
 * StadiumX Cricket-First Smart Stadium Ecosystem &amp; 3D Digital Twin Platform.
 * Modular Monolith Enterprise Backend Core.
 */
@SpringBootApplication
@ConfigurationPropertiesScan
@EnableJpaAuditing
public class StadiumXApplication {

    static {
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
    }

    public static void main(String[] args) {
        SpringApplication.run(StadiumXApplication.class, args);
    }
}
