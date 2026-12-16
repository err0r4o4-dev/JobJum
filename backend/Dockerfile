FROM golang:1.27-alpine AS builder
ENV GOTOOLCHAIN=auto
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /out/api ./cmd/api \
    && CGO_ENABLED=0 go build -o /out/fakeoidc ./cmd/fakeoidc

FROM alpine:3.21
RUN apk add --no-cache ca-certificates tzdata
COPY --from=builder /out/api /usr/local/bin/api
COPY --from=builder /out/fakeoidc /usr/local/bin/fakeoidc
EXPOSE 8080 9400
ENTRYPOINT ["/usr/local/bin/api"]
