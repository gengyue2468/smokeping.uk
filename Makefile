GO      ?= go
PNPM    ?= pnpm
BIN     ?= bin
CGO     ?= 1
GO_PKGS := ./cmd/... ./internal/...

.PHONY: help install dev build build-frontend build-go test test-frontend test-go \
        check check-frontend check-go lint format ci clean

help:
	@printf '%s\n' \
		'install   install frontend dependencies' \
		'dev       run frontend dev server' \
		'build     build frontend and Go binaries into $(BIN)/' \
		'test      run frontend and Go tests' \
		'check     format + type checks and go vet' \
		'lint      frontend ESLint (advisory; has pre-existing issues)' \
		'format    auto-format frontend and Go' \
		'ci        check + test + build (workflow entrypoint)' \
		'clean     remove build output'

install:
	cd frontend && $(PNPM) install --frozen-lockfile

dev:
	cd frontend && $(PNPM) dev

build: build-frontend build-go

build-frontend:
	cd frontend && $(PNPM) build

build-go:
	mkdir -p $(BIN)
	CGO_ENABLED=$(CGO) $(GO) build -trimpath -o $(BIN)/smokeping-reader ./cmd/smokeping-reader
	CGO_ENABLED=0 $(GO) build -trimpath -o $(BIN)/smokeping-api ./cmd/smokeping-api
	CGO_ENABLED=0 $(GO) build -trimpath -o $(BIN)/smokeping-sync ./cmd/smokeping-sync

test: test-frontend test-go

test-frontend:
	cd frontend && $(PNPM) test

test-go:
	CGO_ENABLED=$(CGO) $(GO) test -race $(GO_PKGS)

check: check-frontend check-go

check-frontend:
	cd frontend && $(PNPM) exec prettier --check .
	cd frontend && $(PNPM) check

check-go:
	@files="$$(gofmt -l ./cmd ./internal)"; \
	if [ -n "$$files" ]; then echo "gofmt required:"; echo "$$files"; exit 1; fi
	CGO_ENABLED=$(CGO) $(GO) vet $(GO_PKGS)

lint:
	cd frontend && $(PNPM) exec eslint .

format:
	cd frontend && $(PNPM) format
	gofmt -w ./cmd ./internal

ci: check test build

clean:
	rm -rf $(BIN) frontend/build