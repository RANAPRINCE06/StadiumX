# StadiumX Enterprise Backend (Java 21 / Spring Boot 3.4)

## Overview
This service powers the core business logic, geospatial PostGIS calculations, high-concurrency ticket reservations, and digital twin metadata for the StadiumX cricket ecosystem.

## Prerequisites
- Java 21 LTS (e.g. Eclipse Adoptium Temurin 21)
- Apache Maven 3.9+
- Docker & Docker Compose v2+

## Architecture
Modular Monolith structured under `com.stadiumx`:
- `common`: Standard API response envelopes, error handling, correlation tracking, UUIDv7 base entity.
- `identity`: Stateless Firebase ID token verification and Spring Security configuration.
- `users`: User profile management and concurrency-safe Just-In-Time (JIT) provisioning.
- `stadiums`: Geographic stadium catalog, PostGIS geometries, and structural levels.
- Documented future modules: `venues`, `matches`, `seating`, `bookings`, `payments`, `ticketing`, `navigation`, `groups`, `incidents`, `response`, `notifications`.

## Quick Start (Local Development)

### 1. Launch Infrastructure
Start PostgreSQL 16 (with PostGIS 3.4) and Redis 7.2:
```bash
docker compose -f docker-compose.yml up -d
```

### 2. Run Application
```bash
mvn spring-boot:run -Dspring-boot.run.profiles=local
```

### 3. Access Interfaces
- Swagger UI: [http://localhost:8080/swagger-ui.html](http://localhost:8080/swagger-ui.html)
- OpenAPI JSON: [http://localhost:8080/v3/api-docs](http://localhost:8080/v3/api-docs)
- Actuator Health: [http://localhost:8080/actuator/health](http://localhost:8080/actuator/health)

## Running Tests
Run unit, repository, and ArchUnit modularity tests:
```bash
mvn test
```
