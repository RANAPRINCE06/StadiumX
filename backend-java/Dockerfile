# syntax=docker/dockerfile:1

# ==============================================================================
# Stage 1: Build Spring Boot executable JAR (Java 21 + Maven 3.9.9)
# ==============================================================================
FROM maven:3.9.9-eclipse-temurin-21-alpine AS builder

WORKDIR /workspace

# Cache Maven dependencies separately from source edits
COPY pom.xml ./
RUN mvn -B -q dependency:go-offline

COPY src ./src
RUN mvn -B -DskipTests package

# ==============================================================================
# Stage 2: Minimal non-root Java 21 JRE runtime (prod profile)
# ==============================================================================
FROM eclipse-temurin:21-jre-alpine AS runtime

RUN apk add --no-cache curl \
    && addgroup -g 1001 -S stadiumx \
    && adduser -u 1001 -S -G stadiumx -h /app -s /sbin/nologin stadiumx

WORKDIR /app

COPY --from=builder --chown=stadiumx:stadiumx /workspace/target/stadiumx-backend-*.jar /app/app.jar

USER stadiumx

ENV SPRING_PROFILES_ACTIVE=prod \
    SERVER_PORT=8080 \
    JAVA_OPTS="-XX:MaxRAMPercentage=75.0 -Djava.security.egd=file:/dev/./urandom"

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 \
    CMD curl -fsS http://127.0.0.1:${SERVER_PORT}/actuator/health/readiness || exit 1

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]
