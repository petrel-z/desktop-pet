package main

import (
	"encoding/json"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestParseArgs(t *testing.T) {
	options, err := parseArgs([]string{
		"--agent", "codex",
		"--event", "tool.before",
		"--duration", "1500",
		"--marker", "mypet-managed-hook",
	})
	if err != nil {
		t.Fatalf("parseArgs returned error: %v", err)
	}

	if options.Agent != "codex" {
		t.Fatalf("Agent = %q", options.Agent)
	}
	if options.Event != "tool.before" {
		t.Fatalf("Event = %q", options.Event)
	}
	if options.Duration == nil || *options.Duration != 1500 {
		t.Fatalf("Duration = %v", options.Duration)
	}
}

func TestRunSendsEvent(t *testing.T) {
	tempHome := t.TempDir()
	mypetDir := filepath.Join(tempHome, ".mypet")
	if err := os.MkdirAll(mypetDir, 0o700); err != nil {
		t.Fatal(err)
	}

	var receivedToken string
	var receivedBody map[string]any
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		receivedToken = r.Header.Get("X-Mypet-Token")
		if err := json.NewDecoder(r.Body).Decode(&receivedBody); err != nil {
			t.Fatal(err)
		}
		w.WriteHeader(http.StatusOK)
	}))
	defer server.Close()

	_, port, err := net.SplitHostPort(server.Listener.Addr().String())
	if err != nil {
		t.Fatal(err)
	}

	if err := os.WriteFile(filepath.Join(mypetDir, "token"), []byte("secret-token\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(mypetDir, "port"), []byte(port), 0o600); err != nil {
		t.Fatal(err)
	}

	t.Setenv("HOME", tempHome)
	t.Setenv("USERPROFILE", tempHome)

	client := &http.Client{Timeout: time.Second}
	err = run([]string{"--agent", "claude-code", "--event", "session.end"}, client)
	if err != nil {
		t.Fatalf("run returned error: %v", err)
	}

	if receivedToken != "secret-token" {
		t.Fatalf("token header = %q", receivedToken)
	}
	if receivedBody["agent"] != "claude-code" {
		t.Fatalf("agent body = %v", receivedBody["agent"])
	}
	if receivedBody["event"] != "session.end" {
		t.Fatalf("event body = %v", receivedBody["event"])
	}
}

func TestRunIgnoresMissingAppFiles(t *testing.T) {
	tempHome := t.TempDir()
	t.Setenv("HOME", tempHome)
	t.Setenv("USERPROFILE", tempHome)
	client := &http.Client{Timeout: 10 * time.Millisecond}

	if err := run([]string{"--agent", "codex", "--event", "tool.after"}, client); err != nil {
		t.Fatalf("run should swallow operational errors, got %v", err)
	}
}
