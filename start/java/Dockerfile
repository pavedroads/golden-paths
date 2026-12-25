FROM ghcr.io/pavedroads/images/java-25:2026.12.25@sha256:1824306a43ade0e23658a606e8b6bd4422778a5e5d437cfc7c4035dce32396ca
COPY build/app /app/
ENTRYPOINT ["/usr/bin/java", "-XX:MaxRAMPercentage=60", "-jar", "/app/app.jar"]
