// Package db เก็บ migration ของ goose ไว้ใน binary
package db

import "embed"

//go:embed migrations/*.sql
var Migrations embed.FS
