// Command fakeoidc รัน OpenID Connect provider ปลอมบน 127.0.0.1 สำหรับ dev และ E2E เท่านั้น
package main

import (
	"flag"
	"log"
	"net/http"
	"time"

	"jobjum/backend/internal/fakeoidc"
)

func main() {
	addr := flag.String("addr", "127.0.0.1:9400", "listen address (loopback only)")
	issuerFlag := flag.String("issuer", "", "issuer URL (defaults to http://<addr>)")
	clientID := flag.String("client-id", "jobjum-dev", "client id ที่ยอมรับ")
	clientSecret := flag.String("client-secret", "jobjum-dev-secret", "client secret ของ dev")
	flag.Parse()
	issuer := *issuerFlag
	if issuer == "" {
		issuer = "http://" + *addr
	}
	srv := &http.Server{
		Addr:              *addr,
		Handler:           fakeoidc.New(issuer, *clientID, *clientSecret),
		ReadHeaderTimeout: 5 * time.Second,
	}
	log.Printf("fake OIDC provider (dev only) at %s", issuer)
	log.Fatal(srv.ListenAndServe())
}
