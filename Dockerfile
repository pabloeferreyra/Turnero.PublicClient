FROM golang:1.24-alpine AS build
WORKDIR /app
COPY go.mod ./
COPY main.go ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o turnero-public .

FROM alpine:3.22
RUN apk add --no-cache ca-certificates
WORKDIR /app
COPY --from=build /app/turnero-public .
COPY templates ./templates
COPY static ./static
ENV PORT=8080
EXPOSE 8080
CMD ["./turnero-public"]
