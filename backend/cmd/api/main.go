// Command api รัน JobJum API
package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"jobjum/backend/internal/auth"
	"jobjum/backend/internal/chat"
	"jobjum/backend/internal/notifications"
	"jobjum/backend/internal/platform/config"
	"jobjum/backend/internal/platform/database"
	"jobjum/backend/internal/server"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(logger)
	if err := run(); err != nil {
		slog.Error("api stopped", "err", err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := config.Load(os.Getenv)
	if err != nil {
		return err
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := database.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()
	if cfg.AutoMigrate {
		if err := database.Migrate(ctx, pool); err != nil {
			return err
		}
	}

	ex, verifier, err := auth.NewGoogleClient(ctx, auth.GoogleConfig{
		Issuer:       cfg.OIDCIssuer,
		ClientID:     cfg.GoogleClientID,
		ClientSecret: cfg.GoogleClientSecret,
		RedirectURL:  cfg.BaseURL + "/api/auth/google/callback",
	})
	if err != nil {
		return err
	}

	var sender notifications.Sender
	if cfg.ResendAPIKey != "" && cfg.ResendFrom != "" {
		sender = notifications.NewResendSender(cfg.ResendAPIKey, cfg.ResendFrom)
	}

	var chatProvider chat.Provider
	if cfg.AIAPIKey != "" && cfg.AIModel != "" {
		chatProvider = chat.NewOpenAICompatibleProvider(cfg.AIAPIURL, cfg.AIAPIKey, cfg.AIModel)
	}

	e := server.New(server.Deps{
		Pool:              pool,
		Auth:              auth.Config{BaseURL: cfg.BaseURL, CookieSecure: cfg.CookieSecure, SessionTTL: 30 * 24 * time.Hour, FlowTTL: 10 * time.Minute},
		Exchanger:         ex,
		Verifier:          verifier,
		AllowedOrigin:     cfg.BaseURL,
		InternalJobSecret: cfg.InternalJobSecret,
		UnsubscribeSecret: cfg.UnsubscribeSecret,
		EmailSender:       sender,
		ChatProvider:      chatProvider,
		ChatConfig:        chat.Config{DailyLimit: cfg.ChatDailyLimit},
	})

	// ตั้ง timeout และขนาด header ตาม GO-HTTP-001 (เผื่อเวลารอบ tool calling ของแชท AI)
	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           e,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      120 * time.Second,
		IdleTimeout:       60 * time.Second,
		MaxHeaderBytes:    16 << 10,
	}
	errCh := make(chan error, 1)
	go func() {
		slog.Info("api listening", "port", cfg.Port, "env", cfg.Env)
		if err := srv.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
		close(errCh)
	}()
	select {
	case err := <-errCh:
		return err
	case <-ctx.Done():
	}
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	return srv.Shutdown(shutdownCtx)
}
