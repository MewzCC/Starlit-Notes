package main

import (
	"context"
	"log"
	"os"
	"os/signal"
	"syscall"

	"myblog/internal/blog"
	"myblog/migrations"
)

func main() {
	if len(os.Args) != 2 || (os.Args[1] != "up" && os.Args[1] != "status") {
		log.Fatal("usage: migrate up|status")
	}
	dsn, err := blog.LoadMySQLDSN()
	if err != nil {
		log.Fatal(err)
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := migrations.Run(ctx, dsn, os.Args[1]); err != nil {
		log.Fatal(err)
	}
}
