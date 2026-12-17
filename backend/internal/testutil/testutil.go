// Package testutil มี helper สำหรับ test ที่ใช้ PostgreSQL จริงจาก Docker Compose
package testutil

import (
	"context"
	"os"
	"sync"
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/platform/database"
)

// DefaultTestDatabaseURL ชี้ไปที่ฐานข้อมูล test ใน docker-compose.yml (ค่าสำหรับเครื่อง local เท่านั้น)
const DefaultTestDatabaseURL = "postgres://jobjum:jobjum_local_dev@127.0.0.1:54329/jobjum_test?sslmode=disable"

var migrateOnce sync.Once
var migrateErr error

// DB คืน pool ที่ migrate แล้วและล้างข้อมูลทุกตาราง
// ต้องรัน go test ด้วย -p 1 เพราะทุก package ใช้ฐานข้อมูลเดียวกัน
func DB(t *testing.T) *pgxpool.Pool {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		url = DefaultTestDatabaseURL
	}
	ctx := context.Background()
	pool, err := database.Open(ctx, url)
	if err != nil {
		t.Fatalf("open test database (run `docker compose up -d` first): %v", err)
	}
	t.Cleanup(pool.Close)
	migrateOnce.Do(func() { migrateErr = database.Migrate(ctx, pool) })
	if migrateErr != nil {
		t.Fatalf("migrate: %v", migrateErr)
	}
	truncateAll(t, pool)
	return pool
}

func truncateAll(t *testing.T, pool *pgxpool.Pool) {
	t.Helper()
	_, err := pool.Exec(context.Background(), `
DO $$
DECLARE stmt text;
BEGIN
  SELECT 'TRUNCATE ' || string_agg(format('%I.%I', schemaname, tablename), ', ') || ' CASCADE'
  INTO stmt
  FROM pg_tables
  WHERE schemaname = 'public' AND tablename <> 'goose_db_version';
  IF stmt IS NOT NULL THEN EXECUTE stmt; END IF;
END $$;`)
	if err != nil {
		t.Fatalf("truncate: %v", err)
	}
}

// CreateUser สร้างผู้ใช้สำหรับ test
func CreateUser(t *testing.T, q *dbgen.Queries, sub string) dbgen.User {
	t.Helper()
	u, err := q.UpsertUserByGoogleSub(context.Background(), dbgen.UpsertUserByGoogleSubParams{
		GoogleSub: &sub, Name: "User " + sub, Email: sub + "@example.com",
	})
	if err != nil {
		t.Fatalf("create user: %v", err)
	}
	return u
}

// UUIDString แปลง pgtype.UUID เป็นข้อความ
func UUIDString(u pgtype.UUID) string {
	v, _ := u.Value()
	s, _ := v.(string)
	return s
}
