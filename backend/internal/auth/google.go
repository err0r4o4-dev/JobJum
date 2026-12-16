package auth

import (
	"context"
	"errors"
	"fmt"

	"github.com/coreos/go-oidc/v3/oidc"
	"golang.org/x/oauth2"
)

// GoogleConfig ของ OpenID Connect provider
type GoogleConfig struct {
	Issuer       string // https://accounts.google.com ใน production
	ClientID     string
	ClientSecret string
	RedirectURL  string
}

type oauthExchanger struct{ cfg *oauth2.Config }

// NewGoogleClient อ่าน discovery document แล้วคืน Exchanger กับ verifier ของ ID token
func NewGoogleClient(ctx context.Context, cfg GoogleConfig) (Exchanger, *oidc.IDTokenVerifier, error) {
	provider, err := oidc.NewProvider(ctx, cfg.Issuer)
	if err != nil {
		return nil, nil, fmt.Errorf("oidc discovery: %w", err)
	}
	oc := &oauth2.Config{
		ClientID:     cfg.ClientID,
		ClientSecret: cfg.ClientSecret,
		RedirectURL:  cfg.RedirectURL,
		Endpoint:     provider.Endpoint(),
		// ขอเฉพาะ scope ที่ DESIGN.md › B10 กำหนด
		Scopes: []string{oidc.ScopeOpenID, "email", "profile"},
	}
	verifier := provider.Verifier(&oidc.Config{ClientID: cfg.ClientID})
	return &oauthExchanger{cfg: oc}, verifier, nil
}

func (o *oauthExchanger) AuthCodeURL(state, nonce, verifier string) string {
	return o.cfg.AuthCodeURL(state, oidc.Nonce(nonce), oauth2.S256ChallengeOption(verifier))
}

func (o *oauthExchanger) Exchange(ctx context.Context, code, verifier string) (string, error) {
	tok, err := o.cfg.Exchange(ctx, code, oauth2.VerifierOption(verifier))
	if err != nil {
		return "", fmt.Errorf("token exchange: %w", err)
	}
	raw, ok := tok.Extra("id_token").(string)
	if !ok || raw == "" {
		return "", errors.New("token response has no id_token")
	}
	return raw, nil
}
